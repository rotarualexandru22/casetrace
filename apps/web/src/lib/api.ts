import {
  alertDetailSchema,
  alertSummarySchema,
  customerDetailSchema,
  paginatedSchema,
  ruleSchema,
  sessionResponseSchema,
  type CloseAlertRequest,
  type LoginRequest,
} from "@casetrace/shared";
import { z } from "zod";
import { apiRequest } from "./api-client";

const alertPageSchema = paginatedSchema(alertSummarySchema);
const ruleListSchema = z.object({ data: z.array(ruleSchema) });

// One function per endpoint the web app uses.
export const api = {
  me: () => apiRequest("/api/auth/me", sessionResponseSchema),
  login: (body: LoginRequest) =>
    apiRequest("/api/auth/login", sessionResponseSchema, { method: "POST", body }),
  logout: () => apiRequest<void>("/api/auth/logout", null, { method: "POST" }),
  alerts: (query: string) => apiRequest(`/api/alerts?${query}`, alertPageSchema),
  alert: (id: number) => apiRequest(`/api/alerts/${id}`, alertDetailSchema),
  assignAlert: (id: number) =>
    apiRequest(`/api/alerts/${id}/assign`, alertDetailSchema, { method: "POST" }),
  openAlertCase: (id: number) =>
    apiRequest(`/api/alerts/${id}/open-case`, alertDetailSchema, { method: "POST" }),
  releaseAlert: (id: number) =>
    apiRequest(`/api/alerts/${id}/release`, alertDetailSchema, { method: "POST" }),
  closeAlert: (id: number, body: CloseAlertRequest) =>
    apiRequest(`/api/alerts/${id}/close`, alertDetailSchema, { method: "POST", body }),
  rules: () => apiRequest("/api/rules", ruleListSchema),
  customer: (id: number) => apiRequest(`/api/customers/${id}`, customerDetailSchema),
};
