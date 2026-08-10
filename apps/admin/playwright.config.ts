import os from "node:os";
import path from "node:path";

import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  expect: { timeout: 10_000 },
  fullyParallel: false,
  globalSetup: "./test-support/playwright-global-setup.ts",
  outputDir: path.join(os.tmpdir(), "jewellery-admin-playwright"),
  reporter: "line",
  retries: 0,
  testDir: "./e2e",
  timeout: 45_000,
  workers: 1,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:3011",
    channel: "chrome",
    trace: "retain-on-failure",
  },
});
