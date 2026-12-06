import type { DryRunFigures, Typology } from "@casetrace/shared";
import { sql } from "drizzle-orm";
import type { Db, DbOrTx } from "../../db/client.js";
import type { DetectionWindow, RegisteredRule, RuleHit } from "../../rules-engine/types.js";
import { backtestFigures, countNewKeys, flaggedFromHits } from "./backtest-repository.js";

// Separate from the engine's run lock, so a dry run never blocks a real run.
const DRY_RUN_LOCK_KEY = 7_364_002;
const STATEMENT_TIMEOUT = "20s";

export class DryRunInProgressError extends Error {
  constructor() {
    super("Another dry run is in progress. Try again in a few seconds.");
    this.name = "DryRunInProgressError";
  }
}

// Backtest figures for one set of hits, plus how many alerts a real run would add.
async function figuresFor(
  db: DbOrTx,
  rule: RegisteredRule,
  typology: Typology,
  hits: RuleHit[],
  scope: number[] | undefined,
): Promise<DryRunFigures> {
  const perCustomer = new Map<number, number>();
  for (const hit of hits) {
    perCustomer.set(hit.customerId, (perCustomer.get(hit.customerId) ?? 0) + 1);
  }
  const flagged = flaggedFromHits([...perCustomer.keys()], [...perCustomer.values()]);
  const figures = await backtestFigures(db, typology, flagged, scope);
  const newAlerts = await countNewKeys(
    db,
    hits.map((hit) => `${rule.code}:${hit.dedupeKey}`),
  );
  return { ...figures, newAlerts };
}

// Runs the rule with its stored and proposed params inside a read-only transaction, so it can
// never write. One dry run at a time keeps the free database responsive.
export async function dryRunRule(
  db: Db,
  rule: RegisteredRule,
  typology: Typology,
  storedParams: unknown,
  proposedParams: unknown,
  window: DetectionWindow,
): Promise<{ current: DryRunFigures; proposed: DryRunFigures }> {
  return db.transaction(
    async (tx) => {
      const lock = await tx.execute(
        sql`SELECT pg_try_advisory_xact_lock(${DRY_RUN_LOCK_KEY}) AS locked`,
      );
      if (lock.rows[0]?.locked !== true) throw new DryRunInProgressError();
      await tx.execute(sql`SET LOCAL statement_timeout = ${sql.raw(`'${STATEMENT_TIMEOUT}'`)}`);

      const scope = window.customerIds;
      const current = await figuresFor(
        tx,
        rule,
        typology,
        await rule.run(tx, window, storedParams),
        scope,
      );
      const proposed = await figuresFor(
        tx,
        rule,
        typology,
        await rule.run(tx, window, proposedParams),
        scope,
      );
      return { current, proposed };
    },
    { accessMode: "read only" },
  );
}
