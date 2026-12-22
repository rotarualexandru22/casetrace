import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: ["./src/test/global-setup.ts"],
    // Test files share one database, and some change shared rows such as rule parameters.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    // With --coverage: every source file counts, test helpers excepted; a summary and an HTML report.
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/test/**", "src/**/*.test.ts"],
      reporter: ["text-summary", "html"],
    },
  },
});
