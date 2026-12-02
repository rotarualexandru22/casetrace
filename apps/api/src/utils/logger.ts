import { PROXY_SECRET_HEADER } from "@casetrace/shared";
import { pino, type DestinationStream, type Logger } from "pino";
import type { AppConfig } from "../config/env.js";

// Structured JSON logs in production, readable lines in development; secrets are redacted.
export function createLogger(
  config: Pick<AppConfig, "env" | "logLevel">,
  destination?: DestinationStream,
): Logger {
  const options = {
    level: config.env === "test" ? "silent" : config.logLevel,
    redact: {
      paths: [
        "req.headers.cookie",
        "req.headers.authorization",
        `req.headers["${PROXY_SECRET_HEADER}"]`,
        'res.headers["set-cookie"]',
        "*.password",
        "*.passwordHash",
      ],
      censor: "[redacted]",
    },
    ...(config.env === "development" && {
      transport: { target: "pino-pretty", options: { translateTime: "SYS:HH:MM:ss" } },
    }),
  };
  return destination ? pino(options, destination) : pino(options);
}
