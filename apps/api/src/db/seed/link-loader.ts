import { asc, sql } from "drizzle-orm";
import type { Db } from "../client.js";
import { customerRelatedParties, customers, relatedParties } from "../schema.js";
import type { LinkData } from "./link-data.js";
import type { Dataset } from "./types.js";

export class LinkDataMismatchError extends Error {}

export interface LinkLoadSummary {
  addresses: number;
  relatedParties: number;
  roles: number;
}

// Adds addresses, related parties and roles that are still missing, in one transaction. Nothing is
// deleted or overwritten, so it is safe to repeat on a live database. It refuses to write unless
// the stored customers are exactly the generated ones (ids 1 to n, same name, type and country).
export async function loadLinkData(
  db: Db,
  dataset: Dataset,
  links: LinkData,
): Promise<LinkLoadSummary> {
  return db.transaction(async (tx) => {
    const stored = await tx
      .select({
        id: customers.id,
        name: customers.name,
        type: customers.type,
        country: customers.country,
      })
      .from(customers)
      .orderBy(asc(customers.id));
    const mismatch =
      stored.length !== dataset.customers.length ||
      dataset.customers.some((generated, i) => {
        const row = stored[i];
        return (
          row?.id !== i + 1 ||
          row.name !== generated.name ||
          row.type !== generated.type ||
          row.country !== generated.country
        );
      });
    if (mismatch) {
      throw new LinkDataMismatchError(
        `The ${stored.length} stored customers are not the ${dataset.customers.length} generated ones; nothing was written.`,
      );
    }

    // Only customers without an address get one.
    const addressed = await tx.execute(sql`
      UPDATE customers c
      SET address_line = v.line, postal_code = v.postal_code, city = v.city
      FROM unnest(
        ${sql.param(links.addresses.map((_, i) => i + 1))}::bigint[],
        ${sql.param(links.addresses.map((a) => a.line))}::text[],
        ${sql.param(links.addresses.map((a) => a.postalCode))}::text[],
        ${sql.param(links.addresses.map((a) => a.city))}::text[]
      ) AS v(id, line, postal_code, city)
      WHERE c.id = v.id AND c.address_line IS NULL
    `);

    const addedParties = !links.parties.length
      ? []
      : await tx
          .insert(relatedParties)
          .values(links.parties)
          .onConflictDoNothing({ target: [relatedParties.name, relatedParties.birthDate] })
          .returning({ id: relatedParties.id });

    // A person is identified by name and date of birth, whether added now or by an earlier run.
    const parties = await tx
      .select({
        id: relatedParties.id,
        name: relatedParties.name,
        birthDate: relatedParties.birthDate,
      })
      .from(relatedParties);
    const partyIds = new Map(parties.map((p) => [`${p.name}|${p.birthDate}`, p.id]));
    // Customers that already have any director or owner on record keep exactly those.
    const withRoles = new Set(
      (
        await tx
          .selectDistinct({ customerId: customerRelatedParties.customerId })
          .from(customerRelatedParties)
      ).map((r) => r.customerId),
    );
    const roleRows = links.roles
      .filter((role) => !withRoles.has(role.customerIndex + 1))
      .map((role) => {
        const party = links.parties[role.partyIndex]!;
        const relatedPartyId = partyIds.get(`${party.name}|${party.birthDate}`);
        if (relatedPartyId === undefined)
          throw new Error(`Related party ${role.partyIndex} missing`);
        return { customerId: role.customerIndex + 1, relatedPartyId, role: role.role };
      });
    const addedRoles = roleRows.length
      ? await tx
          .insert(customerRelatedParties)
          .values(roleRows)
          .onConflictDoNothing()
          .returning({ customerId: customerRelatedParties.customerId })
      : [];

    return {
      addresses: addressed.rowCount ?? 0,
      relatedParties: addedParties.length,
      roles: addedRoles.length,
    };
  });
}
