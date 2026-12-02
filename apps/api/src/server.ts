import { createApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { createDb } from "./db/client.js";
import { createLogger } from "./utils/logger.js";

const config = loadConfig();
const logger = createLogger(config);
const { db, pool } = createDb(config.databaseUrl, (err) =>
  logger.warn({ err }, "Idle database connection error"),
);

const server = createApp({ config, db, logger }).listen(config.port, () => {
  logger.info(`API listening on port ${config.port}`);
});

// Stops accepting requests, lets running ones finish, then closes the database pool.
function shutdown(signal: string) {
  logger.info(`${signal} received, shutting down`);
  server.close(() => {
    void pool.end().then(() => process.exit(0));
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
