import {
  investigationSchema,
  type RedFlagCode,
  type RedFlagDecision,
  type SaveAnalysisRequest,
  type SaveDecisionRequest,
  type SaveScopeRequest,
} from "@casetrace/shared";
import { apiRequest } from "./api-client";

// Every investigation change answers with the investigation as it now stands.
const put = (caseId: number, step: string, body: unknown) =>
  apiRequest(`/api/cases/${caseId}/investigation/${step}`, investigationSchema, {
    method: "PUT",
    body,
  });

export const investigationApi = {
  view: (caseId: number) => apiRequest(`/api/cases/${caseId}/investigation`, investigationSchema),
  saveScope: (caseId: number, body: SaveScopeRequest) => put(caseId, "scope", body),
  saveAnalysis: (caseId: number, body: SaveAnalysisRequest) => put(caseId, "analysis", body),
  saveDecision: (caseId: number, body: SaveDecisionRequest) => put(caseId, "decision", body),
  decideFlag: (caseId: number, code: RedFlagCode, decision: RedFlagDecision | null) =>
    put(caseId, `red-flags/${code}`, { decision }),
};
