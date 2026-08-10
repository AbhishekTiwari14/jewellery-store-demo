import { describe, expect, it, vi } from "vitest";

import type { AdminOverviewRepositoryPort } from "../repositories/admin-overview-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { AdminOverviewService } from "./admin-overview-service.js";

function principal(role: AdminAuthenticatedPrincipal["user"]["role"]): AdminAuthenticatedPrincipal {
  return {
    brandId: "507f1f77bcf86cd799439011",
    brandName: "Test Jewellery",
    expiresAt: new Date("2026-08-11T10:00:00.000Z"),
    permissions: ["admin.dashboard.view"],
    sessionId: "507f1f77bcf86cd799439012",
    user: {
      email: `${role}@example.test`,
      id: "507f1f77bcf86cd799439013",
      name: "Test Admin",
      role,
    },
  };
}

describe("AdminOverviewService", () => {
  it("returns real order and inventory summaries for operational roles", async () => {
    const repository: AdminOverviewRepositoryPort = {
      loadAnalyticsOverview: vi.fn().mockResolvedValue({ access: "granted", conversionPercent: 10, orders: 2, revenuePaise: 185_000, sessions: 20 }),
      loadInventoryOverview: vi.fn().mockResolvedValue({
        access: "granted",
        alerts: [],
        availableUnits: 12,
        lowStockItems: 1,
        outOfStockItems: 0,
        reservedUnits: 2,
        totalItems: 5,
      }),
      loadOrderOverview: vi.fn().mockResolvedValue({
        access: "granted",
        awaitingFulfilment: 1,
        paidOrderValuePaise: 185_000,
        paymentAttention: 0,
        recentOrders: [],
        totalOrders: 2,
      }),
    };
    const service = new AdminOverviewService({
      now: () => new Date("2026-08-10T10:00:00.000Z"),
      repository,
    });

    const overview = await service.getOverview(principal("owner"));

    expect(overview.orders).toMatchObject({
      access: "granted",
      paidOrderValuePaise: 185_000,
    });
    expect(overview.inventory).toMatchObject({
      access: "granted",
      availableUnits: 12,
    });
    expect(overview.analytics).toEqual({ access: "granted", conversionPercent: 10, orders: 2, revenuePaise: 185_000, sessions: 20 });
  });

  it("does not query or expose operational data without section permissions", async () => {
    const loadInventoryOverview = vi.fn();
    const loadOrderOverview = vi.fn();
    const loadAnalyticsOverview = vi.fn().mockResolvedValue({ access: "granted", conversionPercent: 0, orders: 0, revenuePaise: 0, sessions: 0 });
    const service = new AdminOverviewService({
      repository: { loadAnalyticsOverview, loadInventoryOverview, loadOrderOverview },
    });

    const overview = await service.getOverview(principal("marketing"));

    expect(overview.orders).toEqual({ access: "forbidden" });
    expect(overview.inventory).toEqual({ access: "forbidden" });
    expect(loadOrderOverview).not.toHaveBeenCalled();
    expect(loadInventoryOverview).not.toHaveBeenCalled();
    expect(loadAnalyticsOverview).toHaveBeenCalledOnce();
  });
});
