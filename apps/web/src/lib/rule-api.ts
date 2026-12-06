import {
  dryRunResultSchema,
  ruleDetailSchema,
  rulePerformanceSchema,
  ruleSchema,
  type UpdateRuleParamsRequest,
} from "@casetrace/shared";
import { z } from "zod";
import { apiRequest } from "./api-client";

const ruleListSchema = z.object({ data: z.array(ruleSchema) });

// One function per rule endpoint used by the admin screens.
export const ruleApi = {
  list: () => apiRequest("/api/rules", ruleListSchema),
  performance: () => apiRequest("/api/rules/performance", rulePerformanceSchema),
  detail: (code: string) => apiRequest(`/api/rules/${code}`, ruleDetailSchema),
  dryRun: (code: string, params: Record<string, unknown>) =>
    apiRequest(`/api/rules/${code}/dry-run`, dryRunResultSchema, {
      method: "POST",
      body: { params },
    }),
  save: (code: string, body: UpdateRuleParamsRequest) =>
    apiRequest(`/api/rules/${code}/params`, ruleDetailSchema, { method: "PUT", body }),
};
