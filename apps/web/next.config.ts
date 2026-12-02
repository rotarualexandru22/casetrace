import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import type { NextConfig } from "next";

// Local runs read the two proxy settings from the root .env; no other secret enters the web app.
const rootEnv = resolve(process.cwd(), "../../.env");
if (existsSync(rootEnv)) {
  const values = parseEnv(readFileSync(rootEnv, "utf8"));
  for (const name of ["API_ORIGIN", "PROXY_SHARED_SECRET"]) {
    if (!process.env[name] && values[name]) process.env[name] = values[name];
  }
}

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
