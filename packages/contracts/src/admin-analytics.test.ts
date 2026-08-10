import { describe, expect, it } from "vitest";

import { adminAnalyticsBackfillBodySchema, adminAnalyticsDashboardSchema, adminAnalyticsQuerySchema } from "./admin-analytics.js";

describe("admin analytics contracts", () => {
  it("validates ordered ISO date ranges", () => {
    expect(adminAnalyticsQuerySchema.parse({ from: "2026-08-01", to: "2026-08-10" })).toEqual({ from: "2026-08-01", to: "2026-08-10" });
    expect(() => adminAnalyticsQuerySchema.parse({ from: "2026-08-11", to: "2026-08-10" })).toThrow();
    expect(() => adminAnalyticsBackfillBodySchema.parse({ from: "not-a-date", to: "2026-08-10" })).toThrow();
  });

  it("rejects non-integer currency breakdowns", () => {
    const base = {
      breakdowns: { collections: [], devices: [], products: [{ cartAdds: 0, key: "p1", label: "Ring", orders: 0, revenuePaise: 10.5, sessions: 0, views: 1 }], sources: [] },
      daily: [], funnel: [], generatedAt: "2026-08-10T00:00:00.000Z", hasData: true, metrics: [],
      previousRange: { from: "2026-07-01", to: "2026-07-31" }, range: { from: "2026-08-01", to: "2026-08-31" }, timezone: "Asia/Kolkata",
    };
    expect(() => adminAnalyticsDashboardSchema.parse(base)).toThrow();
  });
});
