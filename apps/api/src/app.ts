import express, { type Express } from "express";
import { healthRouter } from "./modules/health/health-routes.js";

// Builds the Express app without starting a server, so tests can call it directly.
export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json());

  app.use("/health", healthRouter);

  return app;
}
