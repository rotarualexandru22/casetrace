import type { DbOrTx } from "../../db/client.js";
import { HttpError } from "../../utils/http-error.js";
import { recordAudit } from "../audit/audit-service.js";
import { lockAlerts, updateAlert } from "./alert-repository.js";

const conflict = (code: string, message: string) => new HttpError(409, code, message);

// Locks the alerts and checks that the analyst owns all of them and that they share a customer.
export async function claimAlerts(tx: DbOrTx, alertIds: number[], userId: number) {
  const found = await lockAlerts(tx, alertIds);
  const [first] = found;
  if (!first || found.length !== alertIds.length) throw HttpError.notFound("Alert not found.");
  if (found.some((a) => a.status !== "in_review" || a.assigneeId !== userId)) {
    throw conflict("not_alert_owner", "Every alert must be assigned to you and still in review.");
  }
  if (found.some((a) => a.customerId !== first.customerId)) {
    throw conflict("mixed_customers", "All alerts must belong to the same customer.");
  }
  return {
    customerId: first.customerId,
    highestScore: Math.max(...found.map((a) => a.score)),
  };
}

// Marks claimed alerts as escalated and audits each one with where it went.
export async function escalateAlerts(
  tx: DbOrTx,
  alertIds: number[],
  userId: number,
  target: { sarId: number } | { caseId: number },
): Promise<void> {
  for (const alertId of alertIds) {
    await updateAlert(tx, alertId, { status: "escalated" });
    await recordAudit(tx, {
      actorId: userId,
      action: "alert.escalated",
      entityType: "alert",
      entityId: alertId,
      before: { status: "in_review" },
      after: { status: "escalated", ...target },
    });
  }
}
