import type { Dashboard, DashboardPulse } from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import {
  selectActivity,
  selectAlertCloseReasons,
  selectAlertsByRule,
  selectCaseAgeing,
  selectFlaggedByMonth,
  selectOutcomes,
  selectQaReturnReasons,
  selectSla,
  selectStations,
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

// How many workflow actions the activity feed lists.
export const ACTIVITY_LIMIT = 10;

// Where the work stands, flagged activity by month and the latest actions, from one snapshot.
export async function getDashboardPulse(
  ctx: AppContext,
  now = new Date(),
): Promise<DashboardPulse> {
  return ctx.db.transaction(
    async (tx) => {
      const stations = await selectStations(tx, now);
      const months = await selectFlaggedByMonth(tx);
      const activity = await selectActivity(tx, ACTIVITY_LIMIT);

      return {
        asOf: now.toISOString(),
        stations: {
          alertsUnreviewed: stations.alerts_unreviewed,
          alertsInReview: stations.alerts_in_review,
          sarsQueued: stations.sars_queued,
          sarsAssigned: stations.sars_assigned,
          casesInvestigating: stations.cases_investigating,
          casesOverdue: stations.cases_overdue,
          casesAwaitingRfi: stations.cases_awaiting_rfi,
          casesAwaitingQa: stations.cases_awaiting_qa,
          casesClosed: stations.cases_closed,
        },
        flaggedByMonth: months,
        activity: activity.map((row) => ({
          id: row.id,
          at: row.at.toISOString(),
          actor: row.actor,
          action: row.action,
          entityType: row.entity_type,
          entityId: row.entity_id,
          caseOriginAlertId: row.case_origin_alert_id,
        })),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
