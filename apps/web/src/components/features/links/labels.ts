import type { CustomerSummary, LinkReason, RelatedPartyRole } from "@casetrace/shared";
import { formatMoney } from "@/lib/format";

export const customerReference = (id: number) => `CU-${String(id).padStart(4, "0")}`;

export const REASON_TITLES: Record<LinkReason["kind"], string> = {
  shared_address: "Same address",
  shared_related_party: "Same director or owner",
  shared_counterparty: "Same counterparty",
};

// "12 Canal Street, 1011 AB Amsterdam", or "Not recorded".
export function formatAddress(address: CustomerSummary["address"]): string {
  return address ? `${address.line}, ${address.postalCode} ${address.city}` : "Not recorded";
}

const isZero = (amount: string) => /^0+(\.0+)?$/.test(amount);

function roles(list: RelatedPartyRole[]): string {
  return list.join(" and ");
}

// "paid €1,300.00 and received €40.00", leaving out a direction with no money.
function flow({ paid, received }: { paid: string; received: string }): string {
  const parts = [
    !isZero(paid) ? `paid ${formatMoney(paid)}` : "",
    !isZero(received) ? `received ${formatMoney(received)}` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" and ") : "moved nothing";
}

// One sentence saying exactly what the two customers have in common.
export function reasonText(reason: LinkReason): string {
  switch (reason.kind) {
    case "shared_address":
      return `${reason.addressLine}, ${reason.postalCode} ${reason.city} (${reason.country}).`;
    case "shared_related_party":
      return `${reason.name}: ${roles(reason.subjectRoles)} of the subject, ${roles(reason.linkedRoles)} of this customer.`;
    case "shared_counterparty":
      return `${reason.counterpartyName} (${reason.counterpartyCountry}). The subject ${flow(reason.subject)}; this customer ${flow(reason.linked)}.`;
  }
}
