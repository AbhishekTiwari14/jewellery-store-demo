import { describe, expect, it } from "vitest";

import { adminOverviewSchema } from "./admin-overview.js";

describe("admin overview contracts", () => {
  it("accepts trusted operational data in integer paise", () => {
    const result = adminOverviewSchema.parse({
      analytics: {
        metrics: ["storefront_conversion"],
        status: "planned",
      },
      generatedAt: "2026-08-10T10:00:00.000Z",
      inventory: {
        access: "granted",
        alerts: [],
        availableUnits: 14,
        lowStockItems: 2,
        outOfStockItems: 1,
        reservedUnits: 3,
        totalItems: 8,
      },
      orders: {
        access: "granted",
        awaitingFulfilment: 1,
        paidOrderValuePaise: 129_900,
        paymentAttention: 0,
        recentOrders: [],
        totalOrders: 1,
      },
    });

    expect(result.orders.access).toBe("granted");
    expect(result.analytics.status).toBe("planned");
  });

  it("supports permission states without exposing restricted data", () => {
    const result = adminOverviewSchema.parse({
      analytics: {
        metrics: [
          "product_engagement",
          "returning_customer_rate",
          "storefront_conversion",
        ],
        status: "planned",
      },
      generatedAt: "2026-08-10T10:00:00.000Z",
      inventory: { access: "forbidden" },
      orders: { access: "forbidden" },
    });

    expect(result.inventory).toEqual({ access: "forbidden" });
    expect(JSON.stringify(result)).not.toContain("totalOrders");
  });

  it("rejects fabricated decimal currency values", () => {
    expect(() =>
      adminOverviewSchema.parse({
        analytics: { metrics: [], status: "planned" },
        generatedAt: "2026-08-10T10:00:00.000Z",
        inventory: { access: "forbidden" },
        orders: {
          access: "granted",
          awaitingFulfilment: 0,
          paidOrderValuePaise: 10.5,
          paymentAttention: 0,
          recentOrders: [],
          totalOrders: 0,
        },
      }),
    ).toThrow();
  });
});
