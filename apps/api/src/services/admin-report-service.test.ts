import { adminAnalyticsDashboardSchema, type AdminReportListQuery, type ReportSnapshot, type ReportType } from "@jewellery/contracts";
import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";

import type { AdminInsightRepositoryPort } from "../repositories/admin-insight-repository.js";
import type { AdminReportRecord, AdminReportRepositoryPort } from "../repositories/admin-report-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { AdminReportService } from "./admin-report-service.js";

const now = new Date("2026-08-11T12:00:00.000Z");
const principal: AdminAuthenticatedPrincipal = { brandId: "507f1f77bcf86cd799439011", brandName: "Fixture Jewellery", expiresAt: new Date("2026-08-12T00:00:00.000Z"), permissions: ["reports.view", "reports.generate"], sessionId: "507f1f77bcf86cd799439012", user: { email: "owner@example.test", id: "507f1f77bcf86cd799439013", name: "Owner", role: "owner" } };
const dashboard = adminAnalyticsDashboardSchema.parse({
  breakdowns: { collections: [], devices: [], products: [], sources: [] }, daily: [], funnel: [{ count: 10, definition: "Consented sessions.", key: "sessions", label: "Sessions", ratePercent: 100 }], generatedAt: now.toISOString(), hasData: true,
  metrics: [["sessions", 10, 5, "count"], ["views", 20, 10, "count"], ["cart_adds", 4, 2, "count"], ["checkouts", 3, 1, "count"], ["orders", 2, 1, "count"], ["revenue_paise", 250_000, 100_000, "currency_paise"], ["aov_paise", 125_000, 100_000, "currency_paise"], ["conversion_percent", 20, 20, "percent"]].map(([key, value, previousValue, unit]) => ({ changePercent: 100, definition: `${key} definition`, key, label: String(key), previousValue, unit, value })),
  previousRange: { from: "2026-07-27", to: "2026-08-02" }, range: { from: "2026-08-03", to: "2026-08-09" }, timezone: "Asia/Kolkata",
});

class FakeReportRepository implements AdminReportRepositoryPort {
  private record: AdminReportRecord | null = null;
  public async beginGeneration(_brandId: string, type: ReportType, period: Readonly<{ from: string; to: string }>) {
    if (this.record !== null) return { record: this.record, shouldGenerate: false };
    this.record = { _id: new Types.ObjectId(), createdAt: now, errorMessage: null, generatedAt: null, periodEnd: new Date(`${period.to}T00:00:00.000Z`), periodStart: new Date(`${period.from}T00:00:00.000Z`), snapshot: null, status: "generating", type, updatedAt: now, version: 1 };
    return { record: this.record, shouldGenerate: true };
  }
  public async beginRegeneration(_brandId: string, _reportId: string) {
    if (this.record === null) return null;
    this.record = { ...this.record, errorMessage: null, status: "generating", version: this.record.version + 1 };
    return this.record;
  }
  public async complete(_brandId: string, _reportId: string, version: number, snapshot: ReportSnapshot, generatedAt: Date) {
    if (this.record === null || this.record.version !== version) return null;
    this.record = { ...this.record, errorMessage: null, generatedAt, snapshot, status: "ready", updatedAt: generatedAt };
    return this.record;
  }
  public async fail(_brandId: string, _reportId: string, version: number, errorMessage: string) {
    if (this.record !== null && this.record.version === version) this.record = { ...this.record, errorMessage, status: "failed" };
  }
  public async findById(_brandId: string, _reportId: string) { return this.record; }
  public async list(_brandId: string, _query: AdminReportListQuery) { return { items: this.record === null ? [] : [this.record], totalItems: this.record === null ? 0 : 1 }; }
  public async setDeliveryStatus(_brandId: string, _reportId: string, _status: "pending" | "sent" | "failed", _deliveredAt: Date | null) { return undefined; }
}

const inventoryRepository: AdminInsightRepositoryPort = {
  list: async () => ({ items: [], totalItems: 0 }), loadInventorySignals: async () => [{ available: 0, id: "i1", label: "Moon Ring · Small", productId: "p1", sku: "MOON-S", threshold: 2 }],
  loadOrderSignals: async () => ({ paymentAttempts: 0, paymentFailures: 0, refunds: 0, settledOrders: 0 }), setStatus: async () => null, upsertGenerated: async () => [],
};

describe("AdminReportService", () => {
  it("generates one canonical snapshot idempotently and increments version only on regeneration", async () => {
    const reports = new FakeReportRepository();
    const getDashboard = vi.fn().mockResolvedValue(dashboard);
    const generateInsights = vi.fn().mockResolvedValue({ generated: [], generatedCount: 0 });
    const service = new AdminReportService({ analytics: { backfill: async () => ({ daysProcessed: 1, from: dashboard.range.from, to: dashboard.range.to }), getDashboard }, insightRepository: inventoryRepository, insights: { generate: generateInsights, list: async () => ({ items: [], page: 1, pageSize: 20, totalItems: 0, totalPages: 0 }), setStatus: async () => { throw new Error("Not used"); } }, now: () => now, reports });
    const first = await service.generate(principal, { anchorDate: "2026-08-05", type: "weekly" });
    const repeated = await service.generate(principal, { anchorDate: "2026-08-09", type: "weekly" });
    expect(first).toMatchObject({ period: { from: "2026-08-03", to: "2026-08-09" }, status: "ready", version: 1 });
    expect(first.snapshot?.inventoryRisks[0]).toMatchObject({ risk: "out_of_stock", sku: "MOON-S" });
    expect(repeated.id).toBe(first.id);
    expect(getDashboard).toHaveBeenCalledTimes(1);
    const regenerated = await service.regenerate(principal, first.id);
    expect(regenerated.version).toBe(2);
    expect(getDashboard).toHaveBeenCalledTimes(2);
    await expect(service.list(principal, { page: 1, pageSize: 20 })).resolves.toMatchObject({ totalItems: 1, items: [{ version: 2 }] });
  });

  it("records a failed generation and preserves the original error", async () => {
    const reports = new FakeReportRepository();
    const service = new AdminReportService({ analytics: { backfill: async () => ({ daysProcessed: 1, from: "2026-08-11", to: "2026-08-11" }), getDashboard: async () => { throw new Error("Rollup unavailable"); } }, insightRepository: inventoryRepository, now: () => now, reports });
    await expect(service.generate(principal, { anchorDate: "2026-08-11", type: "daily" })).rejects.toThrow("Rollup unavailable");
    await expect(service.get(principal, (await reports.findById("", ""))!._id.toString())).resolves.toMatchObject({ errorMessage: "Rollup unavailable", status: "failed" });
  });
});
