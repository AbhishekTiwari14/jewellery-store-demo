import type { AdminReport, AdminReportList, AdminReportListQuery, AdminReportGenerateBody } from "@jewellery/contracts";
import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";

import type { DemoRunRecord, DemoSimulationRepositoryPort } from "../repositories/demo-simulation-repository.js";
import type { AdminAnalyticsServicePort } from "./admin-analytics-service.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import type { AdminInsightServicePort } from "./admin-insight-service.js";
import type { AdminReportServicePort } from "./admin-report-service.js";
import { DemoSimulationService } from "./demo-simulation-service.js";
import type { InventoryServicePort } from "./inventory-service.js";

const principal: AdminAuthenticatedPrincipal = { brandId: "507f1f77bcf86cd799439001", brandName: "Fixture Jewellery", expiresAt: new Date("2026-08-20T00:00:00.000Z"), permissions: ["demo.manage"], sessionId: "507f1f77bcf86cd799439002", user: { email: "owner@example.test", id: "507f1f77bcf86cd799439003", name: "Owner", role: "owner" } };
const run: DemoRunRecord = { _id: new Types.ObjectId("507f1f77bcf86cd799439010"), counts: { carts: 10, checkouts: 7, failures: 1, purchases: 5, refunds: 0, repeatCustomers: 1, views: 35, visitors: 24 }, from: new Date("2026-08-01T00:00:00.000Z"), inventoryAdjustments: [{ delta: -7, inventoryItemId: new Types.ObjectId("507f1f77bcf86cd799439011") }], reportIds: [new Types.ObjectId("507f1f77bcf86cd799439012")], scenario: "inventory_risk", seed: "stable-seed", semanticChecksum: "a".repeat(64), to: new Date("2026-08-03T00:00:00.000Z") };
const report: AdminReport = { createdAt: "2026-08-04T00:00:00.000Z", errorMessage: null, generatedAt: "2026-08-04T00:00:00.000Z", id: "507f1f77bcf86cd799439012", period: { from: "2026-08-01", to: "2026-08-03" }, snapshot: null, status: "ready", type: "daily", updatedAt: "2026-08-04T00:00:00.000Z", version: 2 };

function repository(overrides: Partial<DemoSimulationRepositoryPort> = {}): DemoSimulationRepositoryPort {
  return {
    addInventoryAdjustment: vi.fn(), createRun: vi.fn(), deleteTaggedData: vi.fn().mockResolvedValue({ analyticsEventsDeleted: 20, cartsDeleted: 10, customersDeleted: 5, ordersDeleted: 6 }),
    findActiveRuns: vi.fn().mockResolvedValue([run]), findLatestActive: vi.fn().mockResolvedValue(run), insertPlan: vi.fn(), listCatalogue: vi.fn().mockResolvedValue([]),
    listInventoryRiskCandidates: vi.fn().mockResolvedValue([]), markReset: vi.fn(), setReportIds: vi.fn(), ...overrides,
  };
}

function analytics(): AdminAnalyticsServicePort { return { backfill: vi.fn().mockResolvedValue({ daysProcessed: 3, from: "2026-08-01", to: "2026-08-03" }), getDashboard: vi.fn() }; }
function insights(): AdminInsightServicePort { return { generate: vi.fn().mockResolvedValue({ generated: [], generatedCount: 0 }), list: vi.fn(), setStatus: vi.fn() }; }
function reports(): AdminReportServicePort { return { generate: vi.fn<(principal: AdminAuthenticatedPrincipal, input: AdminReportGenerateBody) => Promise<AdminReport>>().mockResolvedValue(report), get: vi.fn(), list: vi.fn<(principal: AdminAuthenticatedPrincipal, query: AdminReportListQuery) => Promise<AdminReportList>>(), regenerate: vi.fn().mockResolvedValue(report) }; }
function inventory(): InventoryServicePort {
  return { commitSale: vi.fn(), manualAdjust: vi.fn().mockResolvedValue({ changed: true, inventory: { available: 10, inventoryItemId: "507f1f77bcf86cd799439011", onHand: 10, reserved: 0 } }), release: vi.fn(), releaseExpiredReservations: vi.fn(), reserve: vi.fn(), returnStock: vi.fn(), setLowStockThreshold: vi.fn() };
}

describe("DemoSimulationService reset", () => {
  it("reverses only tracked inventory deltas and deletes only run-tagged records", async () => {
    const data = repository(); const stock = inventory(); const metrics = analytics(); const insightService = insights(); const reportService = reports();
    const service = new DemoSimulationService(true, { analytics: metrics, insights: insightService, inventory: stock, now: () => new Date("2026-08-05T00:00:00.000Z"), reports: reportService, repository: data });
    const result = await service.reset(principal);
    expect(stock.manualAdjust).toHaveBeenCalledWith(expect.objectContaining({ delta: 7, operationId: `demo-reset-${run._id.toString()}-507f1f77bcf86cd799439011` }));
    expect(data.deleteTaggedData).toHaveBeenCalledWith(principal.brandId, [run._id.toString()]);
    expect(data.markReset).toHaveBeenCalledWith(principal.brandId, [run._id.toString()], new Date("2026-08-05T00:00:00.000Z"));
    expect(metrics.backfill).toHaveBeenCalledWith(principal, { from: "2026-08-01", to: "2026-08-03" });
    expect(insightService.generate).toHaveBeenCalledWith(principal, { from: "2026-08-01", to: "2026-08-03" });
    expect(reportService.regenerate).toHaveBeenCalledWith(principal, "507f1f77bcf86cd799439012");
    expect(result).toMatchObject({ inventoryAdjustmentsReversed: 1, runsReset: 1 });
  });

  it("refuses access when DEMO_MODE is disabled before touching data", async () => {
    const data = repository(); const service = new DemoSimulationService(false, { repository: data });
    await expect(service.reset(principal)).rejects.toMatchObject({ code: "NOT_FOUND", statusCode: 404 });
    expect(data.findActiveRuns).not.toHaveBeenCalled();
  });
});
