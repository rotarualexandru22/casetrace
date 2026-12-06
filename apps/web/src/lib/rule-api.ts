import {
  dryRunResultSchema,
  ruleDetailSchema,
  rulePerformanceSchema,
  type UpdateRuleParamsRequest,
} from "@casetrace/shared";
import { apiRequest } from "./api-client";

// One function per rule endpoint used by the admin screens.
export const ruleApi = {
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
