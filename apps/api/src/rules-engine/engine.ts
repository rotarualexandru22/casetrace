import { eq, sql } from "drizzle-orm";
import type { Db, DbOrTx } from "../db/client.js";
import { alerts, alertTransactions, ruleRuns, rules } from "../db/schema.js";
import { recordAudit } from "../modules/audit/audit-service.js";
import { findRule, RULES } from "./registry.js";
import type { DetectionWindow } from "./types.js";

// Arbitrary constant identifying the engine's advisory lock; only one run at a time.
const RUN_LOCK_KEY = 7_364_001;

export class RunInProgressError extends Error {
  constructor() {
    super("Another rule run is in progress.");
    this.name = "RunInProgressError";
  }
}

export interface RuleRunSummary {
  runId: number;
  windowStart: string;
  windowEnd: string;
  alertsCreated: number;
  rules: { code: string; version: number; hits: number; created: number }[];
}

// Inserts any rule from the registry that is not in the database yet, with its default params
// recorded as its first version.
export async function ensureRules(db: DbOrTx): Promise<void> {
  await db
    .insert(rules)
    .values(
      RULES.map((rule) => ({
        code: rule.code,
        name: rule.name,
        typology: rule.typology,
        description: rule.description,
        severity: rule.severity,
        params: rule.defaultParams,
      })),
    )
    .onConflictDoNothing({ target: rules.code });
  await db.execute(sql`
    INSERT INTO rule_versions (rule_id, version, params, reason)
    SELECT r.id, r.version, r.params, 'Default parameters.'
    FROM rules r
    WHERE NOT EXISTS (SELECT 1 FROM rule_versions v WHERE v.rule_id = r.id)
    ON CONFLICT (rule_id, version) DO NOTHING
  `);
}

// Runs every enabled rule over the window. All alerts of a run are written in one transaction,
// and the unique dedupe key means a repeated run never creates the same alert twice.
export async function runRules(
  db: Db,
  window: DetectionWindow,
  triggeredById: number | null,
): Promise<RuleRunSummary> {
  await ensureRules(db);

  try {
    return await db.transaction(async (tx) => {
      // The lock is taken first, so a refused run leaves no trace in the run history.
      const lock = await tx.execute(
        sql`SELECT pg_try_advisory_xact_lock(${RUN_LOCK_KEY}) AS locked`,
      );
      if (lock.rows[0]?.locked !== true) throw new RunInProgressError();

      const [run] = await tx
        .insert(ruleRuns)
        .values({ windowStart: window.from, windowEnd: window.to, triggeredById })
        .returning({ id: ruleRuns.id });
      if (!run) throw new Error("Rule run insert returned no row");

      const enabled = await tx
        .select()
        .from(rules)
        .where(eq(rules.enabled, true))
        .orderBy(rules.id);
      const perRule: RuleRunSummary["rules"] = [];
      let created = 0;

      for (const stored of enabled) {
        const rule = findRule(stored.code);
        if (!rule) continue;
        const params = rule.parseParams(stored.params);
        const hits = await rule.run(tx, window, params);
        let ruleCreated = 0;

        for (const hit of hits) {
          const [alert] = await tx
            .insert(alerts)
            .values({
              ruleId: stored.id,
              ruleVersion: stored.version,
              runId: run.id,
              customerId: hit.customerId,
              score: hit.score,
              dedupeKey: `${stored.code}:${hit.dedupeKey}`,
              periodStart: hit.periodStart,
              periodEnd: hit.periodEnd,
              // A snapshot of what the rule saw; it is never rewritten by later runs.
              evidence: {
                summary: hit.summary,
                metrics: hit.metrics,
                params,
                transactionCount: hit.transactionIds.length,
              },
            })
            .onConflictDoNothing({ target: alerts.dedupeKey })
            .returning({ id: alerts.id });
          if (!alert) continue;

          ruleCreated += 1;
          if (hit.transactionIds.length > 0) {
            await tx
              .insert(alertTransactions)
              .values(
                hit.transactionIds.map((transactionId) => ({ alertId: alert.id, transactionId })),
              );
          }
        }

        created += ruleCreated;
        perRule.push({
          code: stored.code,
          version: stored.version,
          hits: hits.length,
          created: ruleCreated,
        });
      }

      await tx
        .update(ruleRuns)
        .set({ status: "completed", alertsCreated: created, finishedAt: new Date() })
        .where(eq(ruleRuns.id, run.id));
      await recordAudit(tx, {
        actorId: triggeredById,
        action: "rule_run.completed",
        entityType: "rule_run",
        entityId: run.id,
        after: { alertsCreated: created, rules: perRule },
      });

      return {
        runId: run.id,
        windowStart: window.from.toISOString(),
        windowEnd: window.to.toISOString(),
        alertsCreated: created,
        rules: perRule,
      };
    });
  } catch (error) {
    if (error instanceof RunInProgressError) throw error;
    await recordFailedRun(db, window, triggeredById, error);
    throw error;
  }
}

// The run's own transaction was rolled back, so the failure is recorded and audited separately.
async function recordFailedRun(
  db: Db,
  window: DetectionWindow,
  triggeredById: number | null,
  error: unknown,
): Promise<void> {
  const message = (error instanceof Error ? error.message : "Unknown error").slice(0, 500);
  await db.transaction(async (tx) => {
    const [run] = await tx
      .insert(ruleRuns)
      .values({
        windowStart: window.from,
        windowEnd: window.to,
        triggeredById,
        status: "failed",
        error: message,
        finishedAt: new Date(),
      })
      .returning({ id: ruleRuns.id });
    await recordAudit(tx, {
      actorId: triggeredById,
      action: "rule_run.failed",
      entityType: "rule_run",
      entityId: run?.id ?? null,
      after: { error: message },
    });
  });
}
