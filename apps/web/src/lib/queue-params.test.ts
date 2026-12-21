import { alertListQuerySchema } from "@casetrace/shared";
import { describe, expect, it } from "vitest";
import {
  apiAlertQuery,
  DEFAULT_QUEUE,
  ownerPatch,
  queueSearch,
  readQueueState,
} from "./queue-params";
import { safeReturnPath } from "./safe-path";

const read = (search: string) => readQueueState(new URLSearchParams(search));

describe("queue view in the address", () => {
  it("defaults to unreviewed alerts by score", () => {
    expect(read("")).toEqual(DEFAULT_QUEUE);
    expect(queueSearch(DEFAULT_QUEUE)).toBe("");
  });

  it("ignores values it does not understand", () => {
    const state = read("status=nope&minScore=500&page=-1&pageSize=7&from=2026-02-31&rule=a;b");
    expect(state).toEqual(DEFAULT_QUEUE);
  });

  it("round-trips a filtered view", () => {
    const search = "status=all&rule=P2P_CRYPTO&minScore=70&assignee=me&order=asc&page=3&alert=42";
    expect(read(queueSearch(read(search)))).toEqual(read(search));
  });

  it("builds a query the API accepts, including the whole last day", () => {
    const query = apiAlertQuery(read("rule=P2P_CRYPTO&order=asc&from=2026-09-01&to=2026-09-30"));
    const parsed = alertListQuerySchema.parse(Object.fromEntries(new URLSearchParams(query)));
    expect(parsed).toMatchObject({
      status: "open",
      ruleCode: "P2P_CRYPTO",
      order: "asc",
      periodFrom: "2026-09-01T00:00:00.000Z",
      periodTo: "2026-10-01T00:00:00.000Z",
    });
  });
});

describe("owner filter", () => {
  it("shows your own alerts in every state, since taking one starts its review", () => {
    expect(ownerPatch(DEFAULT_QUEUE, "me")).toEqual({ assignee: "me", status: "all" });
  });

  it("keeps a state the analyst chose, and leaves unassigned alerts unreviewed", () => {
    expect(ownerPatch({ ...DEFAULT_QUEUE, status: "in_review" }, "me")).toEqual({ assignee: "me" });
    expect(ownerPatch(DEFAULT_QUEUE, "none")).toEqual({ assignee: "none" });
    expect(ownerPatch(DEFAULT_QUEUE, undefined)).toEqual({ assignee: undefined });
  });
});

describe("return path after signing in", () => {
  it("keeps paths inside the app", () => {
    expect(safeReturnPath("/alerts?alert=4")).toBe("/alerts?alert=4");
  });

  it("rejects other sites and loops back to login", () => {
    for (const value of [null, "https://evil.test", "//evil.test", "/\\evil.test", "/login"]) {
      expect(safeReturnPath(value)).toBe("/alerts");
    }
  });

  it("rejects values a browser would turn into another site", () => {
    const search = new URLSearchParams("a=%2F%09%2Fevil.test&b=%2F%0A%2Fevil.test");
    const tricks = [search.get("a"), search.get("b"), "/\r/evil.test", "/.//evil.test"];
    for (const value of [...tricks, "/x/..//evil.test", "/%2e//evil.test"]) {
      expect(safeReturnPath(value)).toBe("/alerts");
    }
  });
});
