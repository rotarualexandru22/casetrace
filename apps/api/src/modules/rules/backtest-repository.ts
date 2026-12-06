import type { BacktestFigures, Typology } from "@casetrace/shared";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { DbOrTx } from "../../db/client.js";
import { queryRows } from "../../rules-engine/sql-helpers.js";

// One row per flagged customer: customer_id and how many alerts the rule raised for them.
export type FlaggedSource = SQL;

// Customers and alert counts computed in memory (a dry run), passed in as two arrays.
export function flaggedFromHits(customerIds: number[], alertCounts: number[]): FlaggedSource {
  return sql`
    SELECT f.customer_id, f.alerts
    FROM unnest(${sql.param(customerIds)}::bigint[], ${sql.param(alertCounts)}::int[])
      AS f(customer_id, alerts)
  `;
}

// Customers with alerts already stored for the rule, all versions.
export function flaggedFromStoredAlerts(ruleId: number): FlaggedSource {
  return sql`
    SELECT a.customer_id, COUNT(*)::int AS alerts
    FROM alerts a
    WHERE a.rule_id = ${ruleId}
    GROUP BY a.customer_id
  `;
}

const count = z.coerce.number().int().min(0);
const figuresRow = z.object({
  alerts: count,
  customers_flagged: count,
  true_positives: count,
  other_typology: count,
  false_positives: count,
  labelled: count,
});

// Compares flagged customers with the hidden labels. A customer labelled with the rule's typology
// is a true positive, one labelled with another typology is counted apart, an unlabelled one is a
// false positive. Only these totals leave the database. `scope` limits the labels counted.
export async function backtestFigures(
  db: DbOrTx,
  typology: Typology,
  flagged: FlaggedSource,
  scope?: number[],
): Promise<BacktestFigures> {
  const inScope = scope ? sql`AND s.customer_id = ANY(${sql.param(scope)}::bigint[])` : sql``;
  const [row] = await queryRows(
    db,
    sql`
      WITH flagged AS (${flagged}),
      labels AS (
        SELECT customer_id, bool_or(typology = ${typology}::typology) AS own_typology
        FROM synthetic_labels
        GROUP BY customer_id
      )
      SELECT COALESCE(SUM(f.alerts), 0) AS alerts,
             COUNT(*) AS customers_flagged,
             COUNT(*) FILTER (WHERE l.own_typology) AS true_positives,
             COUNT(*) FILTER (WHERE NOT l.own_typology) AS other_typology,
             COUNT(*) FILTER (WHERE l.customer_id IS NULL) AS false_positives,
             (SELECT COUNT(*) FROM synthetic_labels s
              WHERE s.typology = ${typology}::typology ${inScope}) AS labelled
      FROM flagged f
      LEFT JOIN labels l ON l.customer_id = f.customer_id
    `,
    figuresRow,
  );
  if (!row) throw new Error("Backtest query returned no row");

  return {
    alerts: row.alerts,
    customersFlagged: row.customers_flagged,
    truePositives: row.true_positives,
    otherTypology: row.other_typology,
    falsePositives: row.false_positives,
    labelled: row.labelled,
    precision:
      row.customers_flagged === 0
        ? null
        : (row.true_positives + row.other_typology) / row.customers_flagged,
    recall: row.labelled === 0 ? null : row.true_positives / row.labelled,
  };
}

// How many of these dedupe keys have no stored alert yet.
export async function countNewKeys(db: DbOrTx, keys: string[]): Promise<number> {
  const [row] = await queryRows(
    db,
    sql`
      SELECT COUNT(DISTINCT k.key) AS new_keys
      FROM unnest(${sql.param(keys)}::text[]) AS k(key)
      WHERE NOT EXISTS (SELECT 1 FROM alerts a WHERE a.dedupe_key = k.key)
    `,
    z.object({ new_keys: count }),
  );
  return row?.new_keys ?? 0;
}
