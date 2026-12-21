import { ACTIVITY_ACTIONS, CASE_AGE_BANDS, QA_RETURN_REASONS } from "@casetrace/shared";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { DbOrTx } from "../../db/client.js";
import { alerts, cases, rules } from "../../db/schema.js";
import { queryRows } from "../../rules-engine/sql-helpers.js";

const count = z.coerce.number().int().min(0);

const isOpen = sql`c.status NOT IN ('closed_reviewed', 'closed_escalated')`;
const isClosed = sql`c.status IN ('closed_reviewed', 'closed_escalated')`;

const ruleAlertRow = z.object({
  code: z.string(),
  name: z.string(),
  typology: z.enum(rules.typology.enumValues),
  total: count,
  open: count,
  in_review: count,
  closed_false_positive: count,
  escalated: count,
});

// Alerts of every version per rule, split by status; rules without alerts show zeros.
export function selectAlertsByRule(db: DbOrTx) {
  return queryRows(
    db,
    sql`
      SELECT r.code, r.name, r.typology,
             COUNT(a.id) AS total,
             COUNT(a.id) FILTER (WHERE a.status = 'open') AS open,
             COUNT(a.id) FILTER (WHERE a.status = 'in_review') AS in_review,
             COUNT(a.id) FILTER (WHERE a.status = 'closed_false_positive') AS closed_false_positive,
             COUNT(a.id) FILTER (WHERE a.status = 'escalated') AS escalated
      FROM rules r
      LEFT JOIN alerts a ON a.rule_id = r.id
      GROUP BY r.id
      ORDER BY r.id
    `,
    ruleAlertRow,
  );
}

const caseAgeRow = z.object({
  band: z.enum(CASE_AGE_BANDS),
  high: count,
  medium: count,
  low: count,
  total: count,
});

// Open cases by whole days since opening and priority; every band is listed, empty or not.
export function selectCaseAgeing(db: DbOrTx, now: Date) {
  return queryRows(
    db,
    sql`
      WITH open_cases AS (
        SELECT c.priority,
               GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (${now}::timestamptz - c.opened_at)) / 86400))::int
                 AS days
        FROM cases c
        WHERE ${isOpen}
      )
      SELECT b.band,
             COUNT(o.days) FILTER (WHERE o.priority = 'high') AS high,
             COUNT(o.days) FILTER (WHERE o.priority = 'medium') AS medium,
             COUNT(o.days) FILTER (WHERE o.priority = 'low') AS low,
             COUNT(o.days) AS total
      FROM (VALUES ('0_5', 0, 5, 1), ('6_10', 6, 10, 2), ('11_20', 11, 20, 3),
                   ('21_30', 21, 30, 4), ('over_30', 31, NULL, 5))
        AS b(band, first_day, last_day, position)
      LEFT JOIN open_cases o
        ON o.days >= b.first_day AND (b.last_day IS NULL OR o.days <= b.last_day)
      GROUP BY b.band, b.position
      ORDER BY b.position
    `,
    caseAgeRow,
  );
}

const slaRow = z.object({
  priority: z.enum(cases.priority.enumValues),
  open: count,
  open_past_due: count,
  closed: count,
  closed_late: count,
});

// Due dates kept or missed per priority, highest first. A case closes when QA approves it,
// so a closed case is late when that approving review came after its due date.
export function selectSla(db: DbOrTx, now: Date) {
  return queryRows(
    db,
    sql`
      WITH closures AS (
        SELECT s.case_id, MAX(q.reviewed_at) AS closed_at
        FROM case_submissions s
        JOIN qa_reviews q ON q.submission_id = s.id
        WHERE q.result = 'approved'
        GROUP BY s.case_id
      )
      SELECT p.priority,
             COUNT(c.id) FILTER (WHERE ${isOpen}) AS open,
             COUNT(c.id) FILTER (WHERE ${isOpen} AND c.sla_due_at < ${now}::timestamptz)
               AS open_past_due,
             COUNT(c.id) FILTER (WHERE ${isClosed}) AS closed,
             COUNT(c.id) FILTER (WHERE ${isClosed} AND cl.closed_at > c.sla_due_at) AS closed_late
      FROM unnest(enum_range(NULL::case_priority)) WITH ORDINALITY AS p(priority, position)
      LEFT JOIN cases c ON c.priority = p.priority
      LEFT JOIN closures cl ON cl.case_id = c.id
      GROUP BY p.priority, p.position
      ORDER BY p.position DESC
    `,
    slaRow,
  );
}

const closeReasonRow = z.object({
  reason: z.enum(alerts.closedReason.enumValues),
  count,
});

// Alerts cleared as false positive, by the reason recorded when closing them.
export function selectAlertCloseReasons(db: DbOrTx) {
  return queryRows(
    db,
    sql`
      SELECT r.reason, COUNT(a.id) AS count
      FROM unnest(enum_range(NULL::alert_close_reason)) WITH ORDINALITY AS r(reason, position)
      LEFT JOIN alerts a ON a.closed_reason = r.reason AND a.status = 'closed_false_positive'
      GROUP BY r.reason, r.position
      ORDER BY r.position
    `,
    closeReasonRow,
  );
}

const returnReasonRow = z.object({ reason: z.enum(QA_RETURN_REASONS), count });

// QA returns by reason; a return that gives several reasons counts once under each.
export function selectQaReturnReasons(db: DbOrTx) {
  return queryRows(
    db,
    sql`
      SELECT r.reason, COUNT(q.id) AS count
      FROM unnest(${sql.param([...QA_RETURN_REASONS])}::text[]) WITH ORDINALITY AS r(reason, position)
      LEFT JOIN qa_reviews q ON q.result = 'returned' AND r.reason = ANY(q.reasons)
      GROUP BY r.reason, r.position
      ORDER BY r.position
    `,
    returnReasonRow,
  );
}

const outcomeRow = z.object({
  closed_reviewed: count,
  closed_escalated: count,
  approved: count,
  returned: count,
});

// Closed cases by outcome, and QA decisions by result.
export async function selectOutcomes(db: DbOrTx) {
  const [row] = await queryRows(
    db,
    sql`
      SELECT (SELECT COUNT(*) FROM cases WHERE status = 'closed_reviewed') AS closed_reviewed,
             (SELECT COUNT(*) FROM cases WHERE status = 'closed_escalated') AS closed_escalated,
             (SELECT COUNT(*) FROM qa_reviews WHERE result = 'approved') AS approved,
             (SELECT COUNT(*) FROM qa_reviews WHERE result = 'returned') AS returned
    `,
    outcomeRow,
  );
  if (!row) throw new Error("Outcome query returned no row");
  return row;
}

const stationsRow = z.object({
  alerts_unreviewed: count,
  alerts_in_review: count,
  sars_queued: count,
  sars_assigned: count,
  cases_investigating: count,
  cases_overdue: count,
  cases_awaiting_rfi: count,
  cases_awaiting_qa: count,
  cases_closed: count,
});

// How many records wait at each station of the line right now.
export async function selectStations(db: DbOrTx, now: Date) {
  const [row] = await queryRows(
    db,
    sql`
      SELECT
        (SELECT COUNT(*) FROM alerts WHERE status = 'open') AS alerts_unreviewed,
        (SELECT COUNT(*) FROM alerts WHERE status = 'in_review') AS alerts_in_review,
        (SELECT COUNT(*) FROM sars WHERE status = 'queued') AS sars_queued,
        (SELECT COUNT(*) FROM sars WHERE status = 'assigned') AS sars_assigned,
        (SELECT COUNT(*) FROM cases WHERE status IN ('open', 'in_progress')) AS cases_investigating,
        (SELECT COUNT(*) FROM cases c WHERE ${isOpen} AND c.sla_due_at < ${now}::timestamptz)
          AS cases_overdue,
        (SELECT COUNT(*) FROM cases WHERE status = 'pending_rfi') AS cases_awaiting_rfi,
        (SELECT COUNT(*) FROM cases WHERE status = 'pending_qa') AS cases_awaiting_qa,
        (SELECT COUNT(*) FROM cases c WHERE ${isClosed}) AS cases_closed
    `,
    stationsRow,
  );
  return row!;
}

const monthRow = z.object({ month: z.string(), alerts: count });

// Alerts by the month their flagged activity ended, every month from the first to the last listed.
export function selectFlaggedByMonth(db: DbOrTx) {
  return queryRows(
    db,
    sql`
      WITH bounds AS (
        SELECT date_trunc('month', MIN(period_end) AT TIME ZONE 'UTC') AS first_month,
               date_trunc('month', MAX(period_end) AT TIME ZONE 'UTC') AS last_month
        FROM alerts
      ),
      months AS (
        SELECT generate_series(first_month, last_month, interval '1 month') AS month
        FROM bounds
        WHERE first_month IS NOT NULL
      )
      SELECT to_char(m.month, 'YYYY-MM') AS month, COUNT(a.id) AS alerts
      FROM months m
      LEFT JOIN alerts a ON date_trunc('month', a.period_end AT TIME ZONE 'UTC') = m.month
      GROUP BY m.month
      ORDER BY m.month
    `,
    monthRow,
  );
}

const activityRow = z.object({
  id: z.coerce.number().int().positive(),
  at: z.coerce.date(),
  actor: z.string().nullable(),
  action: z.enum(ACTIVITY_ACTIONS),
  entity_type: z.string(),
  entity_id: z.string().nullable(),
  case_origin_alert_id: z.coerce.number().int().nullable(),
});

// The latest audited workflow actions, newest first; sign-ins and rule tuning stay out.
export function selectActivity(db: DbOrTx, limit: number) {
  return queryRows(
    db,
    sql`
      SELECT l.id, l.at, u.name AS actor, l.action, l.entity_type, l.entity_id,
             k.origin_alert_id AS case_origin_alert_id
      FROM audit_log l
      LEFT JOIN users u ON u.id = l.actor_id
      LEFT JOIN cases k ON l.entity_type = 'case' AND l.entity_id = k.id::text
      WHERE l.action IN (${sql.join(
        ACTIVITY_ACTIONS.map((action) => sql`${action}`),
        sql`, `,
      )})
      ORDER BY l.at DESC, l.id DESC
      LIMIT ${limit}
    `,
    activityRow,
  );
}
