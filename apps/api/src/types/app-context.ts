import type { Logger } from "pino";
import type { AppConfig } from "../config/env.js";
import type { Db } from "../db/client.js";

// Dependencies handed to routers and services, so tests can supply their own.
export interface AppContext {
  config: AppConfig;
  db: Db;
  logger: Logger;
}
