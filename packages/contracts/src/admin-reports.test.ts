import { describe, expect, it } from "vitest";

import { adminReportGenerateBodySchema, adminReportSchema, reportSnapshotSchema } from "./admin-reports.js";

const snapshot = {
  comparisons: [{ changePercent: 20, definition: "Paid orders.", key: "orders", label: "Orders", previousValue: 5, unit: "count", value: 6 }],
  executiveSummary: "Six paid orders were recorded for the selected period.",
  funnel: [{ count: 100, definition: "Consented sessions.", key: "sessions", label: "Sessions", ratePercent: 100 }],
  insights: [], inventoryRisks: [],
  kpis: [{ definition: "Paid orders.", key: "orders", label: "Orders", unit: "count", value: 6 }],
  previousPeriod: { from: "2026-07-27", to: "2026-08-02" }, products: [], sources: [], timezone: "Asia/Kolkata",
} as const;

describe("admin report contracts", () => {
  it("validates a stable report snapshot and generation request", () => {
    expect(reportSnapshotSchema.parse(snapshot).timezone).toBe("Asia/Kolkata");
    expect(adminReportGenerateBodySchema.parse({ anchorDate: "2026-08-05", type: "weekly" })).toEqual({ anchorDate: "2026-08-05", type: "weekly" });
  });

  it("requires a positive generation version and rejects unsupported output fields", () => {
    const report = { createdAt: "2026-08-11T00:00:00.000Z", errorMessage: null, generatedAt: "2026-08-11T00:00:00.000Z", id: "report-1", period: { from: "2026-08-03", to: "2026-08-09" }, snapshot, status: "ready", type: "weekly", updatedAt: "2026-08-11T00:00:00.000Z", version: 1 };
    expect(adminReportSchema.parse(report).version).toBe(1);
    expect(() => adminReportSchema.parse({ ...report, fileUrl: "https://example.test/report.pdf" })).toThrow();
    expect(() => adminReportSchema.parse({ ...report, version: 0 })).toThrow();
  });
});
