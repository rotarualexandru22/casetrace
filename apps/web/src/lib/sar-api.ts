import {
  caseDetailSchema,
  caseSarsSchema,
  customerSummarySchema,
  paginatedSchema,
  sarDetailSchema,
  sarSummarySchema,
  staffListSchema,
  type CreateSarRequest,
  type SaveSarRequest,
  type SubmitSarRequest,
} from "@casetrace/shared";
import { apiRequest } from "./api-client";

const sarPageSchema = paginatedSchema(sarSummarySchema);
const customerPageSchema = paginatedSchema(customerSummarySchema);

// Most SAR changes answer with the SAR as it now stands.
const send = (path: string, body?: unknown, method: "POST" | "PUT" = "POST") =>
  apiRequest(`/api/sars${path}`, sarDetailSchema, { method, body });

// One function per SAR endpoint, plus the lookups its screens need.
export const sarApi = {
  list: (query: string) => apiRequest(`/api/sars?${query}`, sarPageSchema),
  detail: (id: number) => apiRequest(`/api/sars/${id}`, sarDetailSchema),
  create: (body: Partial<CreateSarRequest> & { customerId: number }) => send("", body),
  save: (id: number, body: SaveSarRequest) => send(`/${id}`, body, "PUT"),
  submit: (id: number, body: SubmitSarRequest) => send(`/${id}/submit`, body),
  discard: (id: number) => apiRequest<void>(`/api/sars/${id}/discard`, null, { method: "POST" }),
  removeAlert: (id: number, alertId: number) => send(`/${id}/alerts/${alertId}/remove`),
  take: (id: number) => send(`/${id}/take`),
  takeNext: () => send("/take-next"),
  assign: (id: number, assigneeId: number) => send(`/${id}/assign`, { assigneeId }),
  openCase: (id: number) =>
    apiRequest(`/api/sars/${id}/open-case`, caseDetailSchema, { method: "POST" }),
  forCase: (caseId: number) => apiRequest(`/api/cases/${caseId}/sars`, caseSarsSchema),
  staff: () => apiRequest("/api/users", staffListSchema),
  customers: (query: string) => apiRequest(`/api/customers?${query}`, customerPageSchema),
};
