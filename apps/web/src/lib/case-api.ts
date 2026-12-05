import {
  auditEntrySchema,
  caseDetailSchema,
  caseSubmissionsSchema,
  caseSummarySchema,
  caseTransactionSchema,
  paginatedSchema,
  reviewQueueItemSchema,
  rfiActivitySchema,
  type ChangePriorityRequest,
  type QaReviewRequest,
  type RfiDecisionRequest,
  type RfiReminderRequest,
  type SimulateReplyRequest,
} from "@casetrace/shared";
import { apiRequest } from "./api-client";

const casePageSchema = paginatedSchema(caseSummarySchema);
const timelineSchema = paginatedSchema(caseTransactionSchema);
const reviewQueueSchema = paginatedSchema(reviewQueueItemSchema);
const auditSchema = paginatedSchema(auditEntrySchema);

// Every case change answers with the case as it now stands.
const post = (path: string, body?: unknown) =>
  apiRequest(`/api/cases${path}`, caseDetailSchema, { method: "POST", body });

// One function per case and RFI endpoint.
export const caseApi = {
  list: (query: string) => apiRequest(`/api/cases?${query}`, casePageSchema),
  detail: (id: number) => apiRequest(`/api/cases/${id}`, caseDetailSchema),
  transactions: (id: number, query: string) =>
    apiRequest(`/api/cases/${id}/transactions?${query}`, timelineSchema),
  addAlerts: (id: number, alertIds: number[]) => post(`/${id}/alerts`, { alertIds }),
  start: (id: number) => post(`/${id}/start`),
  changePriority: (id: number, body: ChangePriorityRequest) => post(`/${id}/priority`, body),
  addNote: (id: number, body: string) => post(`/${id}/notes`, { body }),
  submit: (id: number, version: string) => post(`/${id}/submit`, { version }),
  review: (id: number, body: QaReviewRequest) => post(`/${id}/review`, body),
  submissions: (id: number) => apiRequest(`/api/cases/${id}/submissions`, caseSubmissionsSchema),
  reviewQueue: (query: string) => apiRequest(`/api/reviews?${query}`, reviewQueueSchema),
  audit: (id: number, query: string) => apiRequest(`/api/cases/${id}/audit?${query}`, auditSchema),
  sendRfi: (id: number, questions: string) => post(`/${id}/rfis`, { questions }),
  remind: (id: number, rfiId: number, body: RfiReminderRequest) =>
    post(`/${id}/rfis/${rfiId}/reminders`, body),
  respond: (id: number, rfiId: number, response: string) =>
    post(`/${id}/rfis/${rfiId}/response`, { response }),
  decide: (id: number, rfiId: number, body: RfiDecisionRequest) =>
    post(`/${id}/rfis/${rfiId}/decision`, body),
  simulateReply: (id: number, rfiId: number, body: SimulateReplyRequest) =>
    post(`/${id}/rfis/${rfiId}/simulate-reply`, body),
  fastForward: (id: number, rfiId: number) => post(`/${id}/rfis/${rfiId}/fast-forward`),
  rfiActivity: (id: number, rfiId: number) =>
    apiRequest(`/api/cases/${id}/rfis/${rfiId}/activity`, rfiActivitySchema),
};
