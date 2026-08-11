import { describe, expect, it } from "vitest";

import { adminAutomationStatusSchema, cronRunResultSchema } from "./admin-automation.js";

const summary = { brandsFailed: 0, brandsProcessed: 1, reportEmailsSent: 1, reportsFailed: 0, reportsGenerated: 1, reservationsAlreadyProcessed: 0, reservationsReleased: 0, reservationsScanned: 0, rollupsGenerated: 1 };

describe("admin automation contracts", () => {
  it("validates recorded cron summaries and brand-scoped status", () => {
    const run = cronRunResultSchema.parse({ brandResults: [], completedAt: "2026-08-11T12:01:00.000Z", duplicate: false, errors: [], id: "run-1", runKey: "2026-08-11", startedAt: "2026-08-11T12:00:00.000Z", status: "completed", summary });
    expect(run.summary.reportEmailsSent).toBe(1);
    expect(adminAutomationStatusSchema.parse({ enabled: true, lastRun: null, recipientsConfigured: 2, schedule: "0 12 * * *", timezone: "Asia/Kolkata" }).enabled).toBe(true);
  });

  it("rejects fabricated cron states and negative counts", () => {
    expect(() => cronRunResultSchema.parse({ brandResults: [], completedAt: null, duplicate: false, errors: [], id: "run-1", runKey: "2026-08-11", startedAt: "2026-08-11T12:00:00.000Z", status: "invented", summary })).toThrow();
    expect(() => adminAutomationStatusSchema.parse({ enabled: true, lastRun: null, recipientsConfigured: -1, schedule: "0 12 * * *", timezone: "UTC" })).toThrow();
  });
});
