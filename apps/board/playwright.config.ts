/// <reference types="node" />
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PORT ?? 4180);
const baseURL = `http://127.0.0.1:${PORT}`;

/** Runs against a finished build, so build first: `vp build && playwright test`. */
export default defineConfig({
  testDir: "e2e",
  // Not `.test.ts`, which belongs to `vp test`.
  testMatch: "*.e2e.ts",
  outputDir: "test-results",
  timeout: 20_000,
  expect: { timeout: 6_000 },
  fullyParallel: true,
  // Half of the cores unless set.
  workers: process.env.CI ? 2 : undefined,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL,
    locale: "sv-SE",
    timezoneId: "Europe/Stockholm",
    viewport: { width: 1366, height: 768 },
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } },
    },
  ],
  webServer: {
    command: `vp preview --port ${PORT} --strictPort --host 127.0.0.1`,
    url: baseURL,
    reuseExistingServer: false,
  },
});
