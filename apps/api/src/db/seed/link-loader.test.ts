import { asc, count, eq, isNotNull } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createDb, type Db } from "../client.js";
import { runMigrations } from "../run-migrations.js";
import { cases, customerRelatedParties, customers, relatedParties, users } from "../schema.js";
import { generateDataset } from "./generate-dataset.js";
import { generateLinkData } from "./link-data.js";
import { LinkDataMismatchError, loadLinkData } from "./link-loader.js";
import { seedDatabase } from "./seed-database.js";
import { seedUsers } from "./seed-users.js";

// The generated customers alone: enough for link data, and quick to seed.
const full = generateDataset();
const dataset = { ...full, accounts: [], counterparties: [], transactions: [], labels: [] };
const links = generateLinkData(full);

// Runs against its own database, because seeding replaces every customer.
describe("loadLinkData", () => {
  let admin: pg.Client;
  let db: Db;
  let close: (() => Promise<void>) | undefined;
  let dbName: string;

  beforeAll(async () => {
    const url = new URL(inject("testDatabaseUrl"));
    dbName = `${url.pathname.slice(1)}_links`;
    admin = new pg.Client({ connectionString: url.toString() });
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${admin.escapeIdentifier(dbName)} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${admin.escapeIdentifier(dbName)}`);
    url.pathname = `/${dbName}`;
    const created = createDb(url.toString());
    db = created.db;
    close = () => created.pool.end();
    await runMigrations(db);
    await seedDatabase(db, dataset);
    await seedUsers(db, { demo: "link-loader-test-password", admin: "link-loader-test-admin" });
  });

  afterAll(async () => {
    await close?.();
    await admin.query(`DROP DATABASE IF EXISTS ${admin.escapeIdentifier(dbName)} WITH (FORCE)`);
    await admin.end();
  });

  const counts = async () => {
    const [addressed] = await db
      .select({ n: count() })
      .from(customers)
      .where(isNotNull(customers.addressLine));
    const [parties] = await db.select({ n: count() }).from(relatedParties);
    const [roles] = await db.select({ n: count() }).from(customerRelatedParties);
    return { addresses: addressed!.n, relatedParties: parties!.n, roles: roles!.n };
  };

  it("refuses to write when the stored customers are not the generated ones", async () => {
    const [renamed] = await db.select().from(customers).where(eq(customers.id, 5));
    await db.update(customers).set({ name: "Someone else" }).where(eq(customers.id, 5));
    await expect(loadLinkData(db, dataset, links)).rejects.toThrow(LinkDataMismatchError);
    await db.update(customers).set({ name: renamed!.name }).where(eq(customers.id, 5));

    const extra = { ...dataset, customers: [...dataset.customers, dataset.customers[0]!] };
    await expect(loadLinkData(db, extra, links)).rejects.toThrow(LinkDataMismatchError);
    expect(await counts()).toEqual({ addresses: 0, relatedParties: 0, roles: 0 });
  });

  it("adds what is missing, keeps what exists and leaves cases untouched", async () => {
    const [user] = await db.select().from(users).orderBy(asc(users.id)).limit(1);
    const [existing] = await db
      .insert(cases)
      .values({
        customerId: 3,
        priority: "high",
        assigneeId: user!.id,
        slaDueAt: new Date(Date.now() + 864e6),
      })
      .returning();
    const kept = { addressLine: "1 Kept Street", postalCode: "1000", city: "Kept" };
    await db.update(customers).set(kept).where(eq(customers.id, 1));

    const first = await loadLinkData(db, dataset, links);
    expect(first).toEqual({
      addresses: dataset.customers.length - 1,
      relatedParties: links.parties.length,
      roles: links.roles.length,
    });
    expect(await loadLinkData(db, dataset, links)).toEqual({
      addresses: 0,
      relatedParties: 0,
      roles: 0,
    });

    const [one] = await db.select().from(customers).where(eq(customers.id, 1));
    expect(one).toMatchObject(kept);
    const [two] = await db.select().from(customers).where(eq(customers.id, 2));
    expect(two).toMatchObject({
      addressLine: links.addresses[1]!.line,
      postalCode: links.addresses[1]!.postalCode,
      city: links.addresses[1]!.city,
    });
    const [after] = await db.select().from(cases).where(eq(cases.id, existing!.id));
    expect(after).toEqual(existing);
    expect(await counts()).toEqual({
      addresses: dataset.customers.length,
      relatedParties: links.parties.length,
      roles: links.roles.length,
    });
  });

  it("leaves a customer's recorded roles as they are when one is removed", async () => {
    const indexes = links.roles.map((r) => r.customerIndex);
    const customerId = indexes.find((i, at) => indexes.indexOf(i) !== at)! + 1;
    const before = await db
      .select()
      .from(customerRelatedParties)
      .where(eq(customerRelatedParties.customerId, customerId));
    expect(before).toHaveLength(2);
    await db
      .delete(customerRelatedParties)
      .where(eq(customerRelatedParties.customerId, customerId));
    await db.insert(customerRelatedParties).values(before[0]!);

    expect((await loadLinkData(db, dataset, links)).roles).toBe(0);
    const [after] = await db
      .select({ n: count() })
      .from(customerRelatedParties)
      .where(eq(customerRelatedParties.customerId, customerId));
    expect(after!.n).toBe(1);
  });
});
