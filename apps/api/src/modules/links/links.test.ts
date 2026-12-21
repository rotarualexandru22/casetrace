import { customerLinksSchema, type CustomerLinks, type LinkedCustomer } from "@casetrace/shared";
import { eq, inArray } from "drizzle-orm";
import { randomInt } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  customerRelatedParties,
  customers,
  relatedParties,
  syntheticLabels,
} from "../../db/schema.js";
import { alertFactory, claim, openCase, type Agent } from "../../test/alert-flow.js";
import { addTransactions, makeCounterparty, makeCustomer } from "../../test/factory.js";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../../test/test-app.js";
import { getCustomerLinks } from "./link-service.js";

const unique = () => `${Date.now()}${randomInt(1_000_000)}`;

describe("linked customers", () => {
  let t: TestApp;
  let analyst: Agent;
  let analyst2: Agent;
  let qa: Agent;
  let makeAlerts: Awaited<ReturnType<typeof alertFactory>>;
  // Label rows this file adds, removed afterwards so other files see only their own.
  const labelled: number[] = [];

  beforeAll(async () => {
    t = createTestApp();
    [analyst, analyst2, qa] = (await Promise.all(
      [ROLE_EMAILS.analyst, ROLE_EMAILS.analyst2, ROLE_EMAILS.qa].map((email) =>
        signedInAgent(t.app, email),
      ),
    )) as [Agent, Agent, Agent];
    makeAlerts = await alertFactory(t.ctx.db, "LINKS");
  });

  afterAll(async () => {
    if (labelled.length) {
      await t.ctx.db.delete(syntheticLabels).where(inArray(syntheticLabels.customerId, labelled));
    }
    await t.close();
  });

  const links = async (customerId: number) =>
    customerLinksSchema.parse(await getCustomerLinks(t.ctx, customerId)).data;
  const linkTo = (data: LinkedCustomer[], customerId: number) =>
    data.find((linked) => linked.id === customerId);

  async function business(country = "DE") {
    return makeCustomer(t.ctx.db, { type: "business", country });
  }

  async function setAddress(customerId: number, addressLine: string, postalCode: string) {
    await t.ctx.db
      .update(customers)
      .set({ addressLine, postalCode, city: "Fixture City" })
      .where(eq(customers.id, customerId));
  }

  async function party(...holders: [number, "director" | "owner"][]) {
    const [row] = await t.ctx.db
      .insert(relatedParties)
      .values({ name: `Person ${unique()}`, birthDate: "1970-05-01", country: "DE" })
      .returning({ id: relatedParties.id });
    await t.ctx.db
      .insert(customerRelatedParties)
      .values(holders.map(([customerId, role]) => ({ customerId, relatedPartyId: row!.id, role })));
  }

  it("links customers at the same address however it is typed, within one country", async () => {
    const street = `${unique()} Canal Street`;
    const subject = await makeCustomer(t.ctx.db, { country: "NL" });
    const neighbour = await makeCustomer(t.ctx.db, { country: "NL" });
    const abroad = await makeCustomer(t.ctx.db, { country: "BE" });
    await setAddress(subject.customerId, street, "1011 AB");
    await setAddress(
      neighbour.customerId,
      `  ${street.toUpperCase().replace(" ", "   ")} `,
      "1011ab",
    );
    await setAddress(abroad.customerId, street, "1011 AB");

    const data = await links(subject.customerId);
    expect(linkTo(data, neighbour.customerId)?.reasons).toEqual([
      expect.objectContaining({ kind: "shared_address", country: "NL", postalCode: "1011ab" }),
    ]);
    expect(linkTo(data, abroad.customerId)).toBeUndefined();
  });

  it("links businesses sharing a director or owner and names the roles on each side", async () => {
    const subject = await business();
    const sister = await business("FR");
    const person = await makeCustomer(t.ctx.db);
    await party([subject.customerId, "director"], [subject.customerId, "owner"]);
    await party([subject.customerId, "director"], [sister.customerId, "owner"]);
    // The same person named on an individual customer is not a business link.
    await party([subject.customerId, "owner"], [person.customerId, "director"]);

    const data = await links(subject.customerId);
    expect(data.map((linked) => linked.id)).toEqual([sister.customerId]);
    expect(linkTo(data, sister.customerId)?.reasons).toEqual([
      expect.objectContaining({
        kind: "shared_related_party",
        subjectRoles: ["director"],
        linkedRoles: ["owner"],
      }),
    ]);
  });

  it("links a counterparty only when few customers use it and it is not a utility", async () => {
    const [subject, partner, ...crowd] = await Promise.all(
      Array.from({ length: 5 }, () => makeCustomer(t.ctx.db)),
    );
    const supplier = await makeCounterparty(t.ctx.db);
    const popular = await makeCounterparty(t.ctx.db);
    const utility = await makeCounterparty(t.ctx.db, { type: "utility_provider" });
    const pay = (
      accountId: number,
      counterpartyId: number,
      amount: string,
      direction: "in" | "out" = "out",
    ) => ({ accountId, counterpartyId, amount, direction, at: "2026-03-02T10:00:00Z" });

    await addTransactions(t.ctx.db, [
      pay(subject!.accountId, supplier, "1200.50"),
      pay(subject!.accountId, supplier, "99.50"),
      pay(subject!.accountId, supplier, "40.00", "in"),
      pay(partner!.accountId, supplier, "800.00"),
      pay(subject!.accountId, utility, "60.00"),
      pay(partner!.accountId, utility, "70.00"),
      pay(subject!.accountId, popular, "10.00"),
      pay(partner!.accountId, popular, "10.00"),
      ...crowd.map((c) => pay(c.accountId, popular, "10.00")),
    ]);

    const data = await links(subject!.customerId);
    expect(data.map((linked) => linked.id)).toEqual([partner!.customerId]);
    expect(linkTo(data, partner!.customerId)?.reasons).toEqual([
      expect.objectContaining({
        kind: "shared_counterparty",
        subject: { paid: "1300.00", received: "40.00" },
        linked: { paid: "800.00", received: "0.00" },
      }),
    ]);
  });

  it("serves case and SAR readers, with the linked customer's open alerts and case", async () => {
    const { ids, customerId } = await makeAlerts(70, 30);
    await claim(t.ctx.db, analyst, ids[0]!);
    const linkedCase = await openCase(analyst, customerId, [ids[0]!]);
    const street = `${unique()} Harbour Road`;
    const subject = await makeCustomer(t.ctx.db);
    await setAddress(customerId, street, "20095");
    await setAddress(subject.customerId, street, "20095");
    await t.ctx.db.insert(syntheticLabels).values({ customerId, typology: "structuring" });
    labelled.push(customerId);

    // A draft SAR about the subject, readable by its author only.
    const draft = await analyst
      .post("/api/sars")
      .send({ customerId: subject.customerId, alertIds: [] });
    expect(draft.status).toBeLessThan(300);

    const viaSar = await analyst.get(`/api/sars/${draft.body.id}/links`);
    expect(viaSar.status).toBe(200);
    const linked = linkTo((viaSar.body as CustomerLinks).data, customerId);
    // The alert the case was opened from is escalated; the other one is still unreviewed.
    expect(linked).toMatchObject({ openAlerts: 1, case: { id: linkedCase.id, status: "open" } });
    expect(linked?.reasons.map((reason) => reason.kind)).toEqual(["shared_address"]);
    // Labels never leave the API.
    expect(JSON.stringify(viaSar.body)).not.toMatch(/typology|label/i);
    expect((await analyst2.get(`/api/sars/${draft.body.id}/links`)).status).toBe(404);

    const viaCase = await qa.get(`/api/cases/${linkedCase.id}/links`);
    expect(viaCase.status).toBe(200);
    expect(customerLinksSchema.parse(viaCase.body)).toMatchObject({ customerId });
    expect(linkTo(viaCase.body.data, subject.customerId)).toBeDefined();

    expect((await qa.get("/api/cases/999999999/links")).status).toBe(404);
    expect((await request(t.app).get(`/api/cases/${linkedCase.id}/links`)).status).toBe(401);
  });
});
