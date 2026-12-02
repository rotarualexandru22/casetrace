import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditLog } from "../../db/schema.js";
import { createTestApp, type TestApp } from "../../test/test-app.js";
import { recordAudit } from "./audit-service.js";

describe("audit log", () => {
  let t: TestApp;
  let entryId: number;

  beforeAll(async () => {
    t = createTestApp();
    await recordAudit(t.ctx.db, {
      actorId: null,
      action: "test.append_only",
      entityType: "test",
      entityId: 1,
      before: { status: "open" },
      after: { status: "closed" },
    });
    const [row] = await t.ctx.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "test.append_only"));
    entryId = row?.id ?? 0;
  });

  afterAll(async () => {
    await t.close();
  });

  it("stores before and after snapshots", async () => {
    const [row] = await t.ctx.db.select().from(auditLog).where(eq(auditLog.id, entryId));
    expect(row).toMatchObject({
      entityId: "1",
      before: { status: "open" },
      after: { status: "closed" },
    });
    expect(row?.at).toBeInstanceOf(Date);
  });

  it("rejects updates", async () => {
    await expect(
      t.ctx.db.update(auditLog).set({ action: "tampered" }).where(eq(auditLog.id, entryId)),
    ).rejects.toThrow();
  });

  it("rejects deletes", async () => {
    await expect(t.ctx.db.delete(auditLog).where(eq(auditLog.id, entryId))).rejects.toThrow();
  });

  it("rejects truncation", async () => {
    await expect(t.ctx.db.execute(sql`TRUNCATE audit_log`)).rejects.toThrow();
  });
});
