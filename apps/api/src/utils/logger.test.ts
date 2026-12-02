import { PROXY_SECRET_HEADER } from "@casetrace/shared";
import { describe, expect, it } from "vitest";
import { createLogger } from "./logger.js";

describe("createLogger", () => {
  it("never writes credentials carried in request headers", () => {
    const lines: string[] = [];
    const logger = createLogger(
      { env: "production", logLevel: "info" },
      { write: (line: string) => void lines.push(line) },
    );
    logger.info({
      req: {
        headers: {
          cookie: "session-cookie-value",
          authorization: "bearer-value",
          [PROXY_SECRET_HEADER]: "proxy-secret-value",
        },
      },
    });

    const output = lines.join("");
    expect(output).toContain("[redacted]");
    for (const value of ["session-cookie-value", "bearer-value", "proxy-secret-value"]) {
      expect(output).not.toContain(value);
    }
  });
});
