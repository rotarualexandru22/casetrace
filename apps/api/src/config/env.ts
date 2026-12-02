import { z } from "zod";
import { parseDatabaseUrl } from "../db/database-url.js";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  // Number of reverse proxies in front of the API (Render adds one), used for client IPs.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  LOGIN_RATE_LIMIT: z.coerce.number().int().min(1).default(10),
  // Shared with the web app's proxy so its forwarded client address is trusted; empty means unset.
  PROXY_SHARED_SECRET: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(32, "PROXY_SHARED_SECRET must be at least 32 characters").optional(),
  ),
});

export interface AppConfig {
  env: "development" | "test" | "production";
  isProduction: boolean;
  port: number;
  logLevel: z.infer<typeof envSchema>["LOG_LEVEL"];
  databaseUrl: string;
  jwtAccessSecret: Uint8Array;
  trustProxyHops: number;
  loginRateLimit: number;
  proxySharedSecret: string | undefined;
}

// Validates environment variables once at startup and fails with every problem listed, never values.
export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${problems.join("\n")}`);
  }
  const env = parsed.data;
  parseDatabaseUrl(env.DATABASE_URL);

  return {
    env: env.NODE_ENV,
    isProduction: env.NODE_ENV === "production",
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    databaseUrl: env.DATABASE_URL,
    jwtAccessSecret: new TextEncoder().encode(env.JWT_ACCESS_SECRET),
    trustProxyHops: env.TRUST_PROXY_HOPS,
    loginRateLimit: env.LOGIN_RATE_LIMIT,
    proxySharedSecret: env.PROXY_SHARED_SECRET,
  };
}
