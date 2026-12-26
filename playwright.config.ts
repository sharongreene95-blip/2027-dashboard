import { defineConfig } from "@playwright/test";

/** Runs against the built site in `out/`, so build first. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  use: {
    baseURL: "http://localhost:4173",
    timezoneId: "America/Los_Angeles",
    // Set CHROMIUM_PATH to use an installed browser instead of Playwright's own.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node e2e/serve.mjs",
    url: "http://localhost:4173",
    reuseExistingServer: true,
  },
});
