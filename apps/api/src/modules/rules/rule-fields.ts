import { ruleParamFieldSchema, type RuleParamField } from "@casetrace/shared";
import { z } from "zod";
import type { RegisteredRule } from "../../rules-engine/types.js";

// The parts of a JSON Schema property that the parameter form uses.
const propertySchema = z.object({
  type: z.string().optional(),
  title: z.string().optional(),
  description: z.string().optional(),
  unit: z.string().optional(),
  format: z.string().optional(),
  minimum: z.number().optional(),
  maximum: z.number().optional(),
  exclusiveMinimum: z.number().optional(),
  exclusiveMaximum: z.number().optional(),
  minItems: z.number().optional(),
  maxItems: z.number().optional(),
  items: z
    .object({ enum: z.array(z.string()).optional(), pattern: z.string().optional() })
    .optional(),
});

const objectSchema = z.object({ properties: z.record(z.string(), propertySchema) });

// Describes each parameter of a rule from its Zod schema, so the form never drifts from validation.
export function describeParams(rule: RegisteredRule): RuleParamField[] {
  const { properties } = objectSchema.parse(z.toJSONSchema(rule.paramsSchema));
  return Object.entries(properties).map(([key, p]) => {
    const base = { key, title: p.title ?? key, description: p.description, unit: p.unit };
    if (p.type === "number" || p.type === "integer") {
      return ruleParamFieldSchema.parse({
        ...base,
        kind: "number",
        integer: p.type === "integer",
        minimum: p.minimum,
        maximum: p.maximum,
        exclusiveMinimum: p.exclusiveMinimum,
        exclusiveMaximum: p.exclusiveMaximum,
      });
    }
    if (p.type === "array" && p.items?.enum) {
      return ruleParamFieldSchema.parse({
        ...base,
        kind: "choices",
        options: p.items.enum,
        minItems: p.minItems,
      });
    }
    if (p.type === "array") {
      return ruleParamFieldSchema.parse({
        ...base,
        kind: "list",
        pattern: p.items?.pattern,
        minItems: p.minItems,
        maxItems: p.maxItems,
      });
    }
    if (p.type === "string" && p.format === "date") {
      return ruleParamFieldSchema.parse({ ...base, kind: "date" });
    }
    throw new Error(`Parameter ${rule.code}.${key} has a type the editor does not support`);
  });
}
