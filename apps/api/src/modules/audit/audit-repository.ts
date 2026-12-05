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

// Entries about the case itself, the SARs it investigates and the alerts in it.
const aboutCase = (caseId: number) => sql`
  (l.entity_type = 'case' AND l.entity_id = ${String(caseId)})
  OR (l.entity_type = 'sar' AND l.entity_id IN
        (SELECT s.id::text FROM sars s WHERE s.case_id = ${caseId}))
  OR (l.entity_type = 'alert' AND l.entity_id IN
        (SELECT ca.alert_id::text FROM case_alerts ca WHERE ca.case_id = ${caseId}))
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
