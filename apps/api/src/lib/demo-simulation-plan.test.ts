import { describe, expect, it } from "vitest";

import { buildDemoSimulationPlan, type DemoCatalogueVariant } from "./demo-simulation-plan.js";

const catalogue: readonly DemoCatalogueVariant[] = [
  { colour: "Gold", finish: "Polished", imageUrl: "https://example.test/ring.jpg", inventoryItemId: "507f1f77bcf86cd799439031", material: "18k gold", pricePaise: 125_000, productId: "507f1f77bcf86cd799439011", productName: "Orbit Ring", productSlug: "orbit-ring", size: "12", sku: "ORB-RNG-12", title: "Gold / 12", variantId: "507f1f77bcf86cd799439021" },
  { colour: "Silver", finish: "Satin", imageUrl: null, inventoryItemId: "507f1f77bcf86cd799439032", material: "Sterling silver", pricePaise: 89_900, productId: "507f1f77bcf86cd799439012", productName: "Moon Hoops", productSlug: "moon-hoops", size: null, sku: "MON-HOP-01", title: "Silver", variantId: "507f1f77bcf86cd799439022" },
];

const input = { brandId: "507f1f77bcf86cd799439001", catalogue, from: "2026-08-01", scenario: "healthy_store" as const, seed: "stable-seed", to: "2026-08-03" };

describe("demo simulation plan", () => {
  it("is exactly reproducible for the same catalogue, range and seed", () => {
    const first = buildDemoSimulationPlan(input);
    const second = buildDemoSimulationPlan(input);
    expect(second).toEqual(first);
    expect(first.checksum).toHaveLength(64);
    expect(buildDemoSimulationPlan({ ...input, seed: "different-seed" }).checksum).not.toBe(first.checksum);
  });

  it("preserves commerce and analytics invariants", () => {
    const plan = buildDemoSimulationPlan({ ...input, scenario: "inventory_risk" });
    expect(plan.counts.refunds).toBeLessThanOrEqual(plan.counts.purchases);
    expect(plan.orders.filter((order) => order.paymentStatus === "failed")).toHaveLength(plan.counts.failures);
    expect(plan.orders.filter((order) => order.paymentStatus !== "failed")).toHaveLength(plan.counts.purchases);
    expect(plan.carts).toHaveLength(plan.counts.carts);
    expect(plan.customers.filter((customer) => customer.orderCount > 1)).toHaveLength(plan.counts.repeatCustomers);
    expect(plan.events.filter((event) => event.name === "Store Viewed")).toHaveLength(plan.counts.visitors);
    expect(plan.events.filter((event) => event.name === "Product Viewed")).toHaveLength(plan.counts.views);
    for (const order of plan.orders) {
      expect(Number.isSafeInteger(order.totalPaise)).toBe(true);
      expect(order.totalPaise).toBe(order.item.pricePaise);
      expect(order.totalPaise).toBeGreaterThanOrEqual(0);
    }
    expect(new Set(plan.events.map((event) => event.sourceKey)).size).toBe(plan.events.length);
  });
});
