import { customerLinksSchema } from "@casetrace/shared";
import { apiRequest } from "./api-client";

// Customers linked to the subject of a case or a SAR.
export const linkApi = {
  forCase: (caseId: number) => apiRequest(`/api/cases/${caseId}/links`, customerLinksSchema),
  forSar: (sarId: number) => apiRequest(`/api/sars/${sarId}/links`, customerLinksSchema),
};
