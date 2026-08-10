import { adminAnalyticsDashboardSchema } from "@jewellery/contracts";
import { describe, expect, it } from "vitest";

import { buildReportSnapshot, canonicalReportPeriod } from "./report-snapshots.js";

const dashboard = adminAnalyticsDashboardSchema.parse({
  breakdowns: { collections: [], devices: [], products: [{ cartAdds: 4, checkouts: 0, key: "p1", label: "Moon Ring", orders: 2, revenuePaise: 250_000, sessions: 0, views: 30 }], sources: [{ cartAdds: 0, checkouts: 3, key: "instagram", label: "Instagram", orders: 0, revenuePaise: 0, sessions: 20, views: 0 }] },
  daily: [], funnel: [{ count: 20, definition: "Consented sessions.", key: "sessions", label: "Sessions", ratePercent: 100 }], generatedAt: "2026-08-11T00:00:00.000Z", hasData: true,
  metrics: [
    ["sessions", 20, 10, "count"], ["views", 30, 20, "count"], ["cart_adds", 4, 2, "count"], ["checkouts", 3, 1, "count"], ["orders", 2, 1, "count"], ["revenue_paise", 250_000, 100_000, "currency_paise"], ["aov_paise", 125_000, 100_000, "currency_paise"], ["conversion_percent", 10, 10, "percent"],
  ].map(([key, value, previousValue, unit]) => ({ changePercent: 100, definition: `${key} definition`, key, label: String(key), previousValue, unit, value })),
  previousRange: { from: "2026-07-27", to: "2026-08-02" }, range: { from: "2026-08-03", to: "2026-08-09" }, timezone: "Asia/Kolkata",
});

describe("report snapshot generation", () => {
  it("derives canonical daily, ISO-weekly and monthly periods", () => {
    expect(canonicalReportPeriod("daily", "2026-08-05")).toEqual({ from: "2026-08-05", to: "2026-08-05" });
    expect(canonicalReportPeriod("weekly", "2026-08-05")).toEqual({ from: "2026-08-03", to: "2026-08-09" });
    expect(canonicalReportPeriod("weekly", "2026-08-09")).toEqual({ from: "2026-08-03", to: "2026-08-09" });
    expect(canonicalReportPeriod("monthly", "2024-02-15")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
  });

  it("builds a stable snapshot with every required section and derived inventory risk", () => {
    const snapshot = buildReportSnapshot({ dashboard, insights: [], inventory: [
      { available: 0, id: "i1", label: "Moon Ring · Small", sku: "MOON-S", threshold: 2 },
      { available: 8, id: "i2", label: "Moon Ring · Large", sku: "MOON-L", threshold: 2 },
    ] });
    expect(snapshot.executiveSummary).toContain("2 paid orders generated INR 2500.00");
    expect(snapshot.kpis).toHaveLength(8);
    expect(snapshot.comparisons).toHaveLength(8);
    expect(snapshot.funnel).toHaveLength(1);
    expect(snapshot.products[0]?.label).toBe("Moon Ring");
    expect(snapshot.sources[0]?.label).toBe("Instagram");
    expect(snapshot.inventoryRisks).toEqual([{ available: 0, id: "i1", label: "Moon Ring · Small", lowStockThreshold: 2, risk: "out_of_stock", sku: "MOON-S" }]);
  });
});
