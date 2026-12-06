import {
  ruleSchema,
  type DryRunRequest,
  type DryRunResult,
  type Rule,
  type RuleDetail,
  type RulePerformance,
  type RuleRun,
  type RuleRunRequest,
  type UpdateRuleParamsRequest,
} from "@casetrace/shared";
import { isDeepStrictEqual } from "node:util";
import { defaultWindow } from "../../rules-engine/default-window.js";
import { RunInProgressError, runRules, type RuleRunSummary } from "../../rules-engine/engine.js";
import { findRule } from "../../rules-engine/registry.js";
import type { RegisteredRule } from "../../rules-engine/types.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { recordAudit } from "../audit/audit-service.js";
import { backtestFigures, flaggedFromStoredAlerts } from "./backtest-repository.js";
import { DryRunInProgressError, dryRunRule } from "./dry-run.js";
import { describeParams } from "./rule-fields.js";
import {
  findRuleByCode,
  listRecentRuns,
  listRuleVersions,
  listRules,
  lockRuleByCode,
  saveRuleVersion,
  type StoredRule,
} from "./rule-repository.js";

const RECENT_RUNS = 50;
// Postgres error code for a statement cancelled by statement_timeout.
const QUERY_CANCELED = "57014";

// Params with every list sorted, so a different order of the same picks is not a change.
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical).sort();
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, canonical(v)]));
  }
  return value;
}

// Drizzle wraps driver errors, so the Postgres code may sit on the error or its cause.
function isStatementTimeout(error: unknown): boolean {
  const code = (e: unknown) =>
    typeof e === "object" && e !== null && "code" in e ? e.code : undefined;
  const cause = error instanceof Error ? error.cause : undefined;
  return code(error) === QUERY_CANCELED || code(cause) === QUERY_CANCELED;
}

const paramsRecord = ruleSchema.shape.params;

function toRule(r: StoredRule): Rule {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    typology: r.typology,
    description: r.description,
    severity: r.severity,
    enabled: r.enabled,
    version: r.version,
    params: paramsRecord.parse(r.params),
    updatedAt: r.updatedAt.toISOString(),
  };
}

// The stored rule and its code definition; unknown codes are "not found".
async function loadRule(
  ctx: AppContext,
  code: string,
): Promise<{ stored: StoredRule; rule: RegisteredRule }> {
  const rule = findRule(code);
  const stored = rule ? await findRuleByCode(ctx.db, code) : undefined;
  if (!rule || !stored) throw HttpError.notFound("Rule not found.");
  return { stored, rule };
}

// Read-only: rules are created by the seed and by the first engine run, never by a GET.
export async function getRules(ctx: AppContext): Promise<Rule[]> {
  return (await listRules(ctx.db)).map(toRule);
}

// A rule with its editable parameters, code defaults and version history.
export async function getRuleDetail(ctx: AppContext, code: string): Promise<RuleDetail> {
  const { stored, rule } = await loadRule(ctx, code);
  const versions = await listRuleVersions(ctx.db, stored.id);
  return {
    ...toRule(stored),
    defaultParams: paramsRecord.parse(rule.defaultParams),
    fields: describeParams(rule),
    versions: versions.map((v) => ({
      version: v.version,
      params: paramsRecord.parse(v.params),
      reason: v.reason,
      changedByName: v.changedByName,
      createdAt: v.createdAt.toISOString(),
    })),
  };
}

// Saves new params as the next version. The caller must have seen the current version, and
// params identical to the stored ones are refused, so every version is a real change.
export async function updateRuleParams(
  ctx: AppContext,
  code: string,
  request: UpdateRuleParamsRequest,
  actorId: number,
): Promise<RuleDetail> {
  const rule = findRule(code);
  if (!rule) throw HttpError.notFound("Rule not found.");
  const params = rule.parseParams(request.params);

  await ctx.db.transaction(async (tx) => {
    const stored = await lockRuleByCode(tx, code);
    if (!stored) throw HttpError.notFound("Rule not found.");
    if (stored.version !== request.expectedVersion) {
      throw new HttpError(
        409,
        "version_conflict",
        `The rule changed to version ${stored.version} while you were editing. Reload to see it.`,
      );
    }
    const inUse = rule.paramsSchema.safeParse(stored.params);
    if (inUse.success && isDeepStrictEqual(canonical(params), canonical(inUse.data))) {
      throw new HttpError(422, "no_change", "These are the parameters already in use.");
    }
    const version = await saveRuleVersion(tx, stored, params, request.reason, actorId);
    await recordAudit(tx, {
      actorId,
      action: "rule.params_changed",
      entityType: "rule",
      entityId: stored.id,
      before: { version: stored.version, params: stored.params },
      after: { version, params, reason: request.reason },
    });
  });
  return getRuleDetail(ctx, code);
}

// Backtests stored and proposed params over the synthetic year without writing alerts.
// Only aggregate figures are returned and audited; labels never leave the database per customer.
export async function startDryRun(
  ctx: AppContext,
  code: string,
  request: DryRunRequest,
  actorId: number,
): Promise<DryRunResult> {
  const { stored, rule } = await loadRule(ctx, code);
  const proposedParams = rule.parseParams(request.params);
  const inUse = rule.paramsSchema.safeParse(stored.params);
  if (!inUse.success) {
    throw new HttpError(
      409,
      "stored_params_invalid",
      "The parameters in use no longer pass validation, so there is nothing to compare with. Save valid values first.",
    );
  }
  const window = await defaultWindow(ctx.db);
  const started = performance.now();

  let figures;
  try {
    figures = await dryRunRule(ctx.db, rule, stored.typology, inUse.data, proposedParams, window);
  } catch (error) {
    if (error instanceof DryRunInProgressError) {
      throw new HttpError(409, "dry_run_in_progress", error.message);
    }
    if (isStatementTimeout(error)) {
      throw new HttpError(503, "dry_run_timeout", "The dry run took too long. Try again shortly.");
    }
    throw error;
  }

  const result: DryRunResult = {
    code,
    windowStart: window.from.toISOString(),
    windowEnd: window.to.toISOString(),
    ...figures,
    durationMs: Math.round(performance.now() - started),
  };
  await recordAudit(ctx.db, {
    actorId,
    action: "rule.dry_run",
    entityType: "rule",
    entityId: stored.id,
    after: { version: stored.version, params: proposedParams, ...result },
  });
  return result;
}

// Backtest figures of the alerts already stored, per rule.
export async function getRulePerformance(ctx: AppContext): Promise<RulePerformance> {
  const stored = await listRules(ctx.db);
  const data = [];
  for (const rule of stored) {
    const figures = await backtestFigures(ctx.db, rule.typology, flaggedFromStoredAlerts(rule.id));
    data.push({ code: rule.code, figures });
  }
  return { data };
}

// Starts a run over the requested window (or the default one); only one run can be active.
export async function startRun(
  ctx: AppContext,
  request: RuleRunRequest,
  actorId: number,
): Promise<RuleRunSummary> {
  const window =
    request.from && request.to
      ? { from: new Date(request.from), to: new Date(request.to) }
      : await defaultWindow(ctx.db);
  try {
    return await runRules(ctx.db, window, actorId);
  } catch (error) {
    if (error instanceof RunInProgressError) {
      throw new HttpError(409, "run_in_progress", error.message);
    }
    throw error;
  }
}

export async function getRecentRuns(ctx: AppContext): Promise<RuleRun[]> {
  const rows = await listRecentRuns(ctx.db, RECENT_RUNS);
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    windowStart: r.windowStart.toISOString(),
    windowEnd: r.windowEnd.toISOString(),
    alertsCreated: r.alertsCreated,
    triggeredById: r.triggeredById,
    error: r.error,
    startedAt: r.startedAt.toISOString(),
    finishedAt: r.finishedAt?.toISOString() ?? null,
  }));
}
