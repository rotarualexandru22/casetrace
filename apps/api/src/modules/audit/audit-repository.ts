import { auditEntrySchema, type AuditQuery } from "@casetrace/shared";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { DbOrTx } from "../../db/client.js";
import { queryRows } from "../../rules-engine/sql-helpers.js";
import { offsetFor } from "../../utils/pagination.js";

const auditRow = z.object({
  id: z.coerce.number().int(),
  at: z.coerce.date(),
  actor_name: z.string().nullable(),
  action: z.string(),
  entity_type: auditEntrySchema.shape.entityType,
  entity_id: z.coerce.number().int(),
});

// Entries about the case itself, the SARs it investigates and the alerts in it. The audit log
// outlives a reseed that restarts ids, so entries older than the record are another record's.
const aboutCase = (caseId: number) => sql`
  (l.entity_type = 'case' AND l.entity_id = ${String(caseId)}
     AND l.at >= (SELECT c.created_at FROM cases c WHERE c.id = ${caseId}))
  OR (l.entity_type = 'sar' AND EXISTS
        (SELECT 1 FROM sars s
         WHERE s.case_id = ${caseId} AND s.id::text = l.entity_id AND l.at >= s.created_at))
  OR (l.entity_type = 'alert' AND EXISTS
        (SELECT 1 FROM case_alerts ca JOIN alerts a ON a.id = ca.alert_id
         WHERE ca.case_id = ${caseId} AND a.id::text = l.entity_id AND l.at >= a.created_at))
`;

export async function listCaseAudit(db: DbOrTx, caseId: number, query: AuditQuery) {
  const [rows, [totals]] = await Promise.all([
    queryRows(
      db,
      sql`
        SELECT l.id, l.at, u.name AS actor_name, l.action, l.entity_type, l.entity_id
        FROM audit_log l
        LEFT JOIN users u ON u.id = l.actor_id
        WHERE ${aboutCase(caseId)}
        ORDER BY l.at DESC, l.id DESC
        LIMIT ${query.pageSize} OFFSET ${offsetFor(query)}
      `,
      auditRow,
    ),
    queryRows(
      db,
      sql`SELECT COUNT(*) AS total FROM audit_log l WHERE ${aboutCase(caseId)}`,
      z.object({ total: z.coerce.number().int() }),
    ),
  ]);
  return {
    rows: rows.map((row) => ({
      id: row.id,
      at: row.at.toISOString(),
      actorName: row.actor_name,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
    })),
    total: totals?.total ?? 0,
  };
}
