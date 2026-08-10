import { adminAnalyticsDashboardSchema, type AdminInsightListQuery, type InsightStatus } from "@jewellery/contracts";
import type { BusinessInsight, InsightOrderSignals } from "@jewellery/reporting";
import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import type { AdminInsightRepositoryPort, InsightRecord, InventoryInsightSignal } from "../repositories/admin-insight-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { AdminInsightService } from "./admin-insight-service.js";

const principal: AdminAuthenticatedPrincipal = {
  brandId: "507f1f77bcf86cd799439011", brandName: "Fixture Jewellery", expiresAt: new Date("2026-08-20T00:00:00.000Z"),
  permissions: ["analytics.view"], sessionId: "507f1f77bcf86cd799439012",
  user: { email: "owner@example.test", id: "507f1f77bcf86cd799439013", name: "Owner", role: "owner" },
};

const dashboard = adminAnalyticsDashboardSchema.parse({
  breakdowns: {
    collections: [], devices: [],
    products: [{ cartAdds: 2, checkouts: 0, key: "p1", label: "Moon Ring", orders: 0, revenuePaise: 0, sessions: 0, views: 100 }],
    sources: [{ cartAdds: 0, checkouts: 0, key: "social", label: "instagram", orders: 0, revenuePaise: 0, sessions: 40, views: 0 }],
  },
  daily: [], funnel: [], generatedAt: "2026-08-08T00:00:00.000Z", hasData: true,
  metrics: [
    ["sessions", 100, 100, "count"], ["views", 140, 120, "count"], ["cart_adds", 5, 12, "count"], ["checkouts", 20, 16, "count"],
    ["orders", 2, 5, "count"], ["revenue_paise", 200_000, 500_000, "currency_paise"], ["aov_paise", 100_000, 100_000, "currency_paise"], ["conversion_percent", 2, 5, "percent"],
  ].map(([key, value, previousValue, unit]) => ({ changePercent: -10, definition: `${key} definition`, key, label: String(key), previousValue, unit, value })),
  previousRange: { from: "2026-07-25", to: "2026-07-31" }, range: { from: "2026-08-01", to: "2026-08-07" }, timezone: "Asia/Kolkata",
});

class FakeInsightRepository implements AdminInsightRepositoryPort {
  private readonly records = new Map<string, InsightRecord>();
  public readonly inventory: readonly InventoryInsightSignal[] = [
    { available: 0, id: "i1", label: "Moon Ring", productId: "p1", sku: "MOON-1", threshold: 2 },
    { available: 2, id: "i2", label: "Pearl Studs", productId: "p2", sku: "PEARL-1", threshold: 3 },
  ];
  private orderLoadCount = 0;

  public async loadInventorySignals() { return this.inventory; }
  public async loadOrderSignals(): Promise<InsightOrderSignals> {
    this.orderLoadCount += 1;
    return this.orderLoadCount % 2 === 1
      ? { paymentAttempts: 20, paymentFailures: 5, refunds: 3, settledOrders: 20 }
      : { paymentAttempts: 20, paymentFailures: 1, refunds: 1, settledOrders: 20 };
  }
  public async upsertGenerated(_brandId: string, _periodStart: Date, _periodEnd: Date, generatedAt: Date, insights: readonly BusinessInsight[]) {
    return insights.map((insight) => {
      const existing = this.records.get(insight.insightKey);
      const record: InsightRecord = {
        _id: existing?._id ?? new Types.ObjectId(), comparisonPeriod: insight.comparisonPeriod, confidence: insight.confidence,
        generatedAt, insightKey: insight.insightKey, observation: insight.observation, priority: insight.priority, ruleId: insight.ruleId,
        status: existing?.status ?? "active", subject: insight.subject, suggestedExperiments: insight.suggestedExperiments,
        supportingNumbers: insight.supportingNumbers, title: insight.title,
      };
      this.records.set(insight.insightKey, record);
      return record;
    });
  }
  public async list(_brandId: string, query: AdminInsightListQuery) {
    const all = [...this.records.values()].filter((record) => query.status === "all" || record.status === query.status);
    return { items: all.slice((query.page - 1) * query.pageSize, query.page * query.pageSize), totalItems: all.length };
  }
  public async setStatus(_brandId: string, insightId: string, status: InsightStatus) {
    const entry = [...this.records.entries()].find(([, record]) => record._id.toString() === insightId);
    if (entry === undefined) return null;
    const updated = { ...entry[1], status };
    this.records.set(entry[0], updated);
    return updated;
  }
}

describe("AdminInsightService", () => {
  it("generates every deterministic family idempotently and preserves inbox state", async () => {
    const repository = new FakeInsightRepository();
    const service = new AdminInsightService({
      analytics: { backfill: async () => ({ daysProcessed: 1, from: "2026-08-01", to: "2026-08-07" }), getDashboard: async () => dashboard },
      now: () => new Date("2026-08-08T12:00:00.000Z"), repository,
    });
    const first = await service.generate(principal, dashboard.range);
    expect(new Set(first.generated.map((insight) => insight.ruleId))).toEqual(new Set([
      "high_views_low_cart", "checkout_drop_off", "payment_failures", "out_of_stock_demand", "low_stock", "declining_conversion", "elevated_refunds", "weak_traffic_source_conversion",
    ]));
    const dismissed = await service.setStatus(principal, first.generated[0]!.id, "dismissed");
    const second = await service.generate(principal, dashboard.range);
    expect(second.generatedCount).toBe(first.generatedCount);
    expect(second.generated.find((insight) => insight.id === dismissed.id)?.status).toBe("dismissed");
    const dismissedList = await service.list(principal, { page: 1, pageSize: 20, status: "dismissed" });
    expect(dismissedList.totalItems).toBe(1);
  });

  it("returns not found for an unknown inbox item", async () => {
    const service = new AdminInsightService({ repository: new FakeInsightRepository() });
    await expect(service.setStatus(principal, new Types.ObjectId().toString(), "resolved")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
