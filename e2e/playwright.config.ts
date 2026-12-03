import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { defineConfig, devices } from "@playwright/test";

const root = fileURLToPath(new URL("..", import.meta.url));

// Local runs sign in with the demo password from the root .env; CI provides it directly.
const rootEnv = `${root}/.env`;
if (!process.env.DEMO_USER_PASSWORD && existsSync(rootEnv)) {
  const password = parseEnv(readFileSync(rootEnv, "utf8")).DEMO_USER_PASSWORD;
  if (password) process.env.DEMO_USER_PASSWORD = password;
}

const reuseExistingServer = !process.env.CI;

// End-to-end tests run against the built apps and a seeded database.
export default defineConfig({
  testDir: ".",
  // The specs change shared data, so they run one after another.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: "http://localhost:3000" },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: [
    {
      command: "npm run start -w @casetrace/api",
      cwd: root,
      url: "http://localhost:4000/health",
      reuseExistingServer,
    },
    {
      command: "npm run start -w @casetrace/web",
      cwd: root,
      // Pinned, so a hosted address in the shell can never point the tests at a live system.
      env: { API_ORIGIN: "http://localhost:4000" },
      url: "http://localhost:3000/login",
      reuseExistingServer,
    },
  ],
});
