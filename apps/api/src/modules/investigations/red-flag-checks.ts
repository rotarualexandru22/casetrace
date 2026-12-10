import { RED_FLAGS, type RedFlagCode } from "@casetrace/shared";
import { asc, eq } from "drizzle-orm";
import type { DbOrTx } from "../../db/client.js";
import { rules } from "../../db/schema.js";
import { findRule } from "../../rules-engine/registry.js";
import type { DetectionWindow, RuleHit } from "../../rules-engine/types.js";

const MAX_FINDINGS = 3;

const day = (date: Date) => date.toISOString().slice(0, 10);

// The most recent findings, each dated, since some rules look back before the period, and the
// rule version whose thresholds produced them.
function describe(hits: RuleHit[], code: string, version: number): string {
  const newest = [...hits].sort((a, b) => b.periodEnd.getTime() - a.periodEnd.getTime());
  const shown = newest
    .slice(0, MAX_FINDINGS)
    .map((hit) => `${hit.summary} (activity ${day(hit.periodStart)} to ${day(hit.periodEnd)})`);
  const rest = hits.length - shown.length;
  const earlier = rest > 0 ? [`And ${rest} earlier finding(s).`] : [];
  return [...shown, ...earlier, `Check: ${code} v${version}.`].join(" ");
}

// Runs the enabled rules over one customer and period, with their stored thresholds. Reads only.
export async function suggestRedFlags(
  db: DbOrTx,
  window: DetectionWindow,
  only?: RedFlagCode,
): Promise<Map<RedFlagCode, string>> {
  const enabled = await db
    .select()
    .from(rules)
    .where(eq(rules.enabled, true))
    .orderBy(asc(rules.id));
  const suggestions = new Map<RedFlagCode, string>();
  for (const stored of enabled) {
    const rule = findRule(stored.code);
    const flag = RED_FLAGS.find((candidate) => candidate.rule === stored.code);
    if (!rule || !flag || (only && flag.code !== only)) continue;
    const hits = await rule.run(db, window, rule.parseParams(stored.params));
    if (hits.length) suggestions.set(flag.code, describe(hits, stored.code, stored.version));
  }
  return suggestions;
}
