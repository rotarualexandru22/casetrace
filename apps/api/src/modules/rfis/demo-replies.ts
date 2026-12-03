import type { SimulateReplyRequest } from "@casetrace/shared";

// Invented customer replies that stand in for a real correspondent in the demo.
export const DEMO_REPLIES: Record<SimulateReplyRequest["reply"], string> = {
  complete:
    "Please find our explanation below. The transactions relate to our ordinary activity. " +
    "We can provide the source of funds, the purpose of each payment, our relationship with " +
    "each counterparty, and supporting contracts, invoices and bank statements for the period.",
  partial:
    "Most of these payments are connected to our usual business. We have attached some " +
    "invoices, but the documents for the remaining payments are not available at the moment.",
  evasive:
    "These are private matters and we do not understand why you are asking. All payments " +
    "are legitimate. Please do not contact us about this again.",
};
