import type { z } from "zod";
import type { DbOrTx } from "../db/client.js";
import type { ruleSeverity, typology } from "../db/schema.js";

export type Typology = (typeof typology.enumValues)[number];
export type RuleSeverity = (typeof ruleSeverity.enumValues)[number];

// The time span a run looks at; customerIds narrows it, e.g. for tests or a single re-check.
export interface DetectionWindow {
  from: Date;
  to: Date;
  customerIds?: number[];
}

// One finding for one customer, with everything an analyst needs to see why it fired.
export interface RuleHit {
  customerId: number;
  score: number;
  periodStart: Date;
  periodEnd: Date;
  transactionIds: number[];
  // Identifies the suspicious activity itself; the engine prefixes it with the rule code.
  dedupeKey: string;
  summary: string;
  metrics: Record<string, string | number>;
}

export interface RuleDefinition<P> {
  code: string;
  name: string;
  typology: Typology;
  severity: RuleSeverity;
  description: string;
  paramsSchema: z.ZodType<P>;
  defaultParams: P;
  detect: (db: DbOrTx, window: DetectionWindow, params: P) => Promise<RuleHit[]>;
}

// A rule with its parameter type hidden, so rules with different params share one registry.
export interface RegisteredRule {
  code: string;
  name: string;
  typology: Typology;
  severity: RuleSeverity;
  description: string;
  defaultParams: unknown;
  paramsSchema: z.ZodType;
  run: (db: DbOrTx, window: DetectionWindow, rawParams: unknown) => Promise<RuleHit[]>;
  parseParams: (rawParams: unknown) => unknown;
}

// Validates stored params against the rule's schema before every run.
export function defineRule<P>(definition: RuleDefinition<P>): RegisteredRule {
  const parseParams = (rawParams: unknown) => definition.paramsSchema.parse(rawParams);
  return {
    code: definition.code,
    name: definition.name,
    typology: definition.typology,
    severity: definition.severity,
    description: definition.description,
    defaultParams: definition.defaultParams,
    paramsSchema: definition.paramsSchema,
    parseParams,
    run: (db, window, rawParams) => definition.detect(db, window, parseParams(rawParams)),
  };
}
