import { dashboardSchema } from "@casetrace/shared";
import { apiRequest } from "./api-client";

// The dashboard endpoint, readable by every role.
export const dashboardApi = {
  summary: () => apiRequest("/api/dashboard", dashboardSchema),
};
