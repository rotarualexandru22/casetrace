import type { Dashboard } from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import {
  selectAlertCloseReasons,
  selectAlertsByRule,
  selectCaseAgeing,
  selectOutcomes,
  selectQaReturnReasons,
  selectSla,
} from "./dashboard-repository.js";

// Reads every schedule from one snapshot, so the figures agree with each other and with `asOf`.
export async function getDashboard(ctx: AppContext, now = new Date()): Promise<Dashboard> {
  return ctx.db.transaction(
    async (tx) => {
      const rules = await selectAlertsByRule(tx);
      const ageing = await selectCaseAgeing(tx, now);
      const sla = await selectSla(tx, now);
      const closeReasons = await selectAlertCloseReasons(tx);
      const returnReasons = await selectQaReturnReasons(tx);
      const outcomes = await selectOutcomes(tx);

      return {
        asOf: now.toISOString(),
        alertsByRule: rules.map((row) => {
          const decided = row.closed_false_positive + row.escalated;
          return {
            code: row.code,
            name: row.name,
            typology: row.typology,
            total: row.total,
            open: row.open,
            inReview: row.in_review,
            clearedFalsePositive: row.closed_false_positive,
            escalated: row.escalated,
            falsePositiveShare: decided === 0 ? null : row.closed_false_positive / decided,
          };
        }),
        caseAgeing: ageing,
        sla: sla.map((row) => ({
          priority: row.priority,
          open: row.open,
          openPastDue: row.open_past_due,
          closed: row.closed,
          closedLate: row.closed_late,
        })),
        dispositions: {
          alertCloseReasons: closeReasons,
          caseOutcomes: {
            closedReviewed: outcomes.closed_reviewed,
            closedEscalated: outcomes.closed_escalated,
          },
          qaReviews: { approved: outcomes.approved, returned: outcomes.returned },
          qaReturnReasons: returnReasons,
        },
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
