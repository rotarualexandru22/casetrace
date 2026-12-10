import cookieParser from "cookie-parser";
import express, { type Express } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { createAlertRouter } from "./modules/alerts/alert-routes.js";
import { createAuthRouter } from "./modules/auth/auth-routes.js";
import { createCaseRouter } from "./modules/cases/case-routes.js";
import { createCustomerRouter } from "./modules/customers/customer-routes.js";
import { createDashboardRouter } from "./modules/dashboard/dashboard-routes.js";
import { createReviewRouter } from "./modules/reviews/review-routes.js";
import { healthRouter } from "./modules/health/health-routes.js";
import { createRuleRouter } from "./modules/rules/rule-routes.js";
import { createSarRouter } from "./modules/sars/sar-routes.js";
import { createUserRouter } from "./modules/users/user-routes.js";
import type { AppContext } from "./types/app-context.js";

// Builds the Express app without starting a server, so tests can call it directly.
export function createApp(ctx: AppContext): Express {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", ctx.config.trustProxyHops);

  // Security headers, request logging, and bounded JSON and cookie parsing.
  app.use(helmet());
  app.use(pinoHttp({ logger: ctx.logger }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.use("/health", healthRouter);
  app.use("/api/auth", createAuthRouter(ctx));
  app.use("/api/users", createUserRouter(ctx));
  app.use("/api/customers", createCustomerRouter(ctx));
  app.use("/api/rules", createRuleRouter(ctx));
  app.use("/api/alerts", createAlertRouter(ctx));
  app.use("/api/cases", createCaseRouter(ctx));
  app.use("/api/reviews", createReviewRouter(ctx));
  app.use("/api/sars", createSarRouter(ctx));
  app.use("/api/dashboard", createDashboardRouter(ctx));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
