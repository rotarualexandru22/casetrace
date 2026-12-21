import { SHARED_COUNTERPARTY_MAX_CUSTOMERS } from "@casetrace/shared";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { DbOrTx } from "../../db/client.js";
import { cases, customers } from "../../db/schema.js";
import { queryRows } from "../../rules-engine/sql-helpers.js";

// Linked customers beyond this are left out whole; the planted data stays far below it.
export const MAX_LINKED_CUSTOMERS = 50;

// Compares addresses as people write them: any whitespace collapsed, case ignored, postcode
// without whitespace. Only these fixed column names reach `sql.raw`.
type AddressColumn = "c.address_line" | "s.address_line";
type PostcodeColumn = "c.postal_code" | "s.postal_code";
const normalLine = (column: AddressColumn) =>
  sql.raw(`lower(btrim(regexp_replace(${column}, '[[:space:]]+', ' ', 'g')))`);
const normalCode = (column: PostcodeColumn) =>
  sql.raw(`upper(regexp_replace(${column}, '[[:space:]]', '', 'g'))`);

const linkRow = z.object({
  customer_id: z.coerce.number().int(),
  kind: z.enum(["shared_address", "shared_related_party", "shared_counterparty"]),
  detail: z.record(z.string(), z.unknown()),
  name: z.string(),
  type: z.enum(customers.type.enumValues),
  country: z.string(),
  risk_rating: z.enum(customers.riskRating.enumValues),
  open_alerts: z.coerce.number().int(),
  case_id: z.coerce.number().int().nullable(),
  case_origin_alert_id: z.coerce.number().int().nullable(),
  case_status: z.enum(cases.status.enumValues).nullable(),
});

export type LinkRow = z.infer<typeof linkRow>;

// Every customer linked to the subject, one row per reason:
// - the same normalised address line and postcode in the same country;
// - the same director or owner (one related party) at both businesses;
// - the same counterparty, when it serves only a few customers and is not a utility or tax office.
// Each row carries the linked customer's open alerts and its open (or else latest) case.
export function selectLinks(db: DbOrTx, customerId: number) {
  return queryRows(
    db,
    sql`
      WITH subject AS (
        SELECT id, type, country, address_line, postal_code FROM customers WHERE id = ${customerId}
      ),
      subject_flows AS (
        SELECT t.counterparty_id,
               COALESCE(SUM(t.amount) FILTER (WHERE t.direction = 'out'), 0.00) AS paid,
               COALESCE(SUM(t.amount) FILTER (WHERE t.direction = 'in'), 0.00) AS received
        FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        WHERE a.customer_id = ${customerId} AND t.counterparty_id IS NOT NULL
        GROUP BY t.counterparty_id
      ),
      shared_flows AS (
        SELECT a.customer_id, t.counterparty_id,
               COALESCE(SUM(t.amount) FILTER (WHERE t.direction = 'out'), 0.00) AS paid,
               COALESCE(SUM(t.amount) FILTER (WHERE t.direction = 'in'), 0.00) AS received
        FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        WHERE t.counterparty_id IN (SELECT counterparty_id FROM subject_flows)
        GROUP BY a.customer_id, t.counterparty_id
      ),
      narrow AS (
        SELECT counterparty_id
        FROM shared_flows
        GROUP BY counterparty_id
        HAVING COUNT(*) <= ${SHARED_COUNTERPARTY_MAX_CUSTOMERS}
      ),
      party_roles AS (
        SELECT customer_id, related_party_id, array_agg(role::text ORDER BY role) AS roles
        FROM customer_related_parties
        GROUP BY customer_id, related_party_id
      ),
      reasons AS (
        SELECT c.id AS customer_id, 'shared_address' AS kind,
               jsonb_build_object('addressLine', c.address_line, 'postalCode', c.postal_code,
                                  'city', c.city, 'country', c.country) AS detail
        FROM subject s
        JOIN customers c
          ON c.id <> s.id
         AND c.country = s.country
         AND ${normalLine("c.address_line")} = ${normalLine("s.address_line")}
         AND ${normalCode("c.postal_code")} = ${normalCode("s.postal_code")}

        UNION ALL

        SELECT other.customer_id, 'shared_related_party',
               jsonb_build_object('name', p.name, 'subjectRoles', mine.roles,
                                  'linkedRoles', other.roles)
        FROM subject s
        JOIN party_roles mine ON mine.customer_id = s.id
        JOIN party_roles other
          ON other.related_party_id = mine.related_party_id AND other.customer_id <> s.id
        JOIN customers c ON c.id = other.customer_id
        JOIN related_parties p ON p.id = mine.related_party_id
        WHERE s.type = 'business' AND c.type = 'business'

        UNION ALL

        SELECT f.customer_id, 'shared_counterparty',
               jsonb_build_object(
                 'counterpartyName', cp.name, 'counterpartyCountry', cp.country,
                 'subject', jsonb_build_object('paid', mine.paid::text,
                                               'received', mine.received::text),
                 'linked', jsonb_build_object('paid', f.paid::text, 'received', f.received::text))
        FROM shared_flows f
        JOIN narrow n ON n.counterparty_id = f.counterparty_id
        JOIN subject_flows mine ON mine.counterparty_id = f.counterparty_id
        JOIN counterparties cp ON cp.id = f.counterparty_id
        WHERE f.customer_id <> ${customerId}
          AND cp.type NOT IN ('utility_provider', 'tax_authority')
      ),
      ranked AS (
        SELECT r.*, dense_rank() OVER (ORDER BY r.customer_id) AS position FROM reasons r
      )
      SELECT r.customer_id, r.kind, r.detail,
             c.name, c.type, c.country, c.risk_rating,
             (SELECT COUNT(*) FROM alerts a
              WHERE a.customer_id = c.id AND a.status IN ('open', 'in_review')) AS open_alerts,
             lc.id AS case_id, lc.origin_alert_id AS case_origin_alert_id, lc.status AS case_status
      FROM ranked r
      JOIN customers c ON c.id = r.customer_id
      LEFT JOIN LATERAL (
        SELECT k.id, k.origin_alert_id, k.status
        FROM cases k
        WHERE k.customer_id = c.id
        ORDER BY (k.status NOT IN ('closed_reviewed', 'closed_escalated')) DESC,
                 k.opened_at DESC, k.id DESC
        LIMIT 1
      ) lc ON TRUE
      WHERE r.position <= ${MAX_LINKED_CUSTOMERS}
      ORDER BY r.customer_id, r.kind
    `,
    linkRow,
  );
}
