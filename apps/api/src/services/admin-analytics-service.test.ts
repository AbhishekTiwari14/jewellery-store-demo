import { ANALYTICS_EVENT_NAMES } from "@jewellery/analytics";
import type { MetricRollupValue } from "@jewellery/reporting";
import { describe, expect, it, vi } from "vitest";

import type { AdminAnalyticsRepositoryPort, StoredRollup } from "../repositories/admin-analytics-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { AdminAnalyticsService } from "./admin-analytics-service.js";

const principal: AdminAuthenticatedPrincipal = {
  brandId: "507f1f77bcf86cd799439011",
  brandName: "Fixture Jewellery",
  expiresAt: new Date("2026-08-12T00:00:00.000Z"),
  permissions: ["analytics.view", "analytics.backfill"],
  sessionId: "507f1f77bcf86cd799439012",
  user: { email: "owner@example.test", id: "507f1f77bcf86cd799439013", name: "Owner", role: "owner" },
};

function row(day: string, metric: StoredRollup["metric"], value: number, dimension: StoredRollup["dimension"] = "all", dimensionValue = "all", label = "All traffic"): StoredRollup {
  return { day: new Date(`${day}T00:00:00.000Z`), dimension, dimensionValue, label, metric, value };
}

describe("AdminAnalyticsService", () => {
  it("builds current totals, previous comparison, funnel and every breakdown", async () => {
    const current = [
      row("2026-08-10", "sessions", 10), row("2026-08-10", "views", 14), row("2026-08-10", "cart_adds", 4), row("2026-08-10", "checkouts", 3), row("2026-08-10", "orders", 2), row("2026-08-10", "revenue_paise", 300_000), row("2026-08-10", "views", 6, "product", "p1", "Moon Ring"), row("2026-08-10", "orders", 2, "product", "p1", "Moon Ring"), row("2026-08-10", "revenue_paise", 300_000, "product", "p1", "Moon Ring"), row("2026-08-10", "views", 5, "collection", "c1", "Moonlight"), row("2026-08-10", "sessions", 7, "source", "instagram", "instagram"), row("2026-08-10", "sessions", 8, "device", "mobile", "mobile"),
    ];
    const previous = [row("2026-08-09", "sessions", 8), row("2026-08-09", "orders", 1), row("2026-08-09", "revenue_paise", 100_000)];
    const repository: AdminAnalyticsRepositoryPort = {
      completedDays: vi.fn().mockResolvedValue(new Set(["2026-08-09", "2026-08-10"])),
      getBrandTimezone: vi.fn().mockResolvedValue("Asia/Kolkata"),
      loadInputs: vi.fn(),
      loadRollups: vi.fn().mockImplementation((_brand, from: string) => Promise.resolve(from === "2026-08-10" ? current : previous)),
      replaceDay: vi.fn(),
    };
    const dashboard = await new AdminAnalyticsService({ now: () => new Date("2026-08-11T12:00:00.000Z"), repository }).getDashboard(principal, { from: "2026-08-10", to: "2026-08-10" });

    expect(dashboard.metrics.find((metric) => metric.key === "revenue_paise")).toMatchObject({ changePercent: 200, previousValue: 100_000, value: 300_000 });
    expect(dashboard.metrics.find((metric) => metric.key === "aov_paise")?.value).toBe(150_000);
    expect(dashboard.metrics.find((metric) => metric.key === "conversion_percent")?.value).toBe(20);
    expect(dashboard.funnel.map((step) => step.count)).toEqual([10, 6, 4, 3, 2]);
    expect(dashboard.breakdowns.products[0]).toMatchObject({ label: "Moon Ring", orders: 2, revenuePaise: 300_000, views: 6 });
    expect(dashboard.breakdowns.collections[0]?.label).toBe("Moonlight");
    expect(dashboard.breakdowns.sources[0]?.sessions).toBe(7);
    expect(dashboard.breakdowns.devices[0]?.sessions).toBe(8);
  });

  it("force-rebuilds historical days repeatably", async () => {
    const replacements: MetricRollupValue[][] = [];
    const repository: AdminAnalyticsRepositoryPort = {
      completedDays: vi.fn(),
      getBrandTimezone: vi.fn().mockResolvedValue("Asia/Kolkata"),
      loadInputs: vi.fn().mockResolvedValue({
        events: [{ name: ANALYTICS_EVENT_NAMES.STORE_VIEWED, properties: { path: "/" }, sessionId: "session-1" }],
        orders: [{ items: [], totalPaise: 50_000 }],
      }),
      loadRollups: vi.fn(),
      replaceDay: vi.fn().mockImplementation((_brand, _day, rows: readonly MetricRollupValue[]) => { replacements.push([...rows]); return Promise.resolve(); }),
    };
    const service = new AdminAnalyticsService({ repository });
    await service.backfill(principal, { from: "2026-08-01", to: "2026-08-01" });
    await service.backfill(principal, { from: "2026-08-01", to: "2026-08-01" });

    expect(replacements).toHaveLength(2);
    expect(repository.loadInputs).toHaveBeenNthCalledWith(
      1,
      principal.brandId,
      new Date("2026-07-31T18:30:00.000Z"),
      new Date("2026-08-01T18:30:00.000Z"),
    );
    expect(replacements[0]).toEqual(replacements[1]);
    expect(replacements[0]).toEqual(expect.arrayContaining([expect.objectContaining({ metric: "orders", value: 1 }), expect.objectContaining({ metric: "revenue_paise", value: 50_000 })]));
  });

  it("rejects oversized dashboard and backfill ranges", async () => {
    const repository = { getBrandTimezone: vi.fn().mockResolvedValue("UTC") } as unknown as AdminAnalyticsRepositoryPort;
    const service = new AdminAnalyticsService({ repository });
    await expect(service.getDashboard(principal, { from: "2026-01-01", to: "2026-08-01" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(service.backfill(principal, { from: "2025-01-01", to: "2026-08-01" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
