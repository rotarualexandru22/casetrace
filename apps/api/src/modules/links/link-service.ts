import { linkReasonSchema, type CustomerLinks, type LinkedCustomer } from "@casetrace/shared";
import { eq } from "drizzle-orm";
import { cases } from "../../db/schema.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { requireVisibleSar } from "../sars/sar-service.js";
import { selectLinks, type LinkRow } from "./link-repository.js";

// Groups reason rows into one entry per linked customer, in the order the rows arrive.
export function groupLinks(rows: LinkRow[]): LinkedCustomer[] {
  const linked = new Map<number, LinkedCustomer>();
  for (const row of rows) {
    const reason = linkReasonSchema.parse({ ...row.detail, kind: row.kind });
    const entry = linked.get(row.customer_id);
    if (entry) {
      entry.reasons.push(reason);
      continue;
    }
    linked.set(row.customer_id, {
      id: row.customer_id,
      name: row.name,
      type: row.type,
      country: row.country,
      riskRating: row.risk_rating,
      openAlerts: row.open_alerts,
      case:
        row.case_id !== null && row.case_status !== null
          ? { id: row.case_id, originAlertId: row.case_origin_alert_id, status: row.case_status }
          : null,
      reasons: [reason],
    });
  }
  return [...linked.values()];
}

export async function getCustomerLinks(
  ctx: AppContext,
  customerId: number,
): Promise<CustomerLinks> {
  return { customerId, data: groupLinks(await selectLinks(ctx.db, customerId)) };
}

// Customers linked to the subject of a case; every signed-in role reads cases.
export async function getCaseLinks(ctx: AppContext, caseId: number): Promise<CustomerLinks> {
  const [row] = await ctx.db
    .select({ customerId: cases.customerId })
    .from(cases)
    .where(eq(cases.id, caseId));
  if (!row) throw HttpError.notFound("Case not found.");
  return getCustomerLinks(ctx, row.customerId);
}

// Customers linked to the subject of a SAR, for whoever may read that SAR.
export async function getSarLinks(
  ctx: AppContext,
  sarId: number,
  userId: number,
): Promise<CustomerLinks> {
  const sar = await requireVisibleSar(ctx, sarId, userId);
  return getCustomerLinks(ctx, sar.customerId);
}
