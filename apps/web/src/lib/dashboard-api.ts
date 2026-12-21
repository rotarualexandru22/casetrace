import { dashboardPulseSchema, dashboardSchema } from "@casetrace/shared";
import { apiRequest } from "./api-client";

// The dashboard endpoints, readable by every role.
export const dashboardApi = {
  summary: () => apiRequest("/api/dashboard", dashboardSchema),
  pulse: () => apiRequest("/api/dashboard/pulse", dashboardPulseSchema),
};

// Every dashboard query shares this prefix, so one invalidation refreshes them all.
export const DASHBOARD_KEY = ["dashboard"] as const;
