import { describe, expect, it } from "vitest";

import { BUSINESS_INSIGHT_RULE_IDS, generateBusinessInsights, type BusinessInsightInput } from "./business-insights.js";

const fixture: BusinessInsightInput = {
  comparisonPeriod: { current: { from: "2026-08-01", to: "2026-08-07" }, previous: { from: "2026-07-25", to: "2026-07-31" } },
  current: { cartAdds: 5, checkouts: 20, conversionPercent: 2, orders: 2, productViews: 140, sessions: 100 },
  inventory: [
    { available: 0, id: "i1", label: "Moon Ring", productId: "p1", sku: "MOON-1", threshold: 2 },
    { available: 2, id: "i2", label: "Pearl Studs", productId: "p2", sku: "PEARL-1", threshold: 3 },
  ],
  orders: {
    current: { paymentAttempts: 20, paymentFailures: 5, refunds: 3, settledOrders: 20 },
    previous: { paymentAttempts: 20, paymentFailures: 1, refunds: 1, settledOrders: 20 },
  },
  previous: { cartAdds: 12, checkouts: 16, conversionPercent: 5, orders: 5, productViews: 120, sessions: 100 },
  products: [
    { cartAdds: 2, id: "p1", label: "Moon Ring", views: 100 },
    { cartAdds: 3, id: "p2", label: "Pearl Studs", views: 40 },
  ],
  sources: [{ checkouts: 0, id: "social", label: "instagram", sessions: 40 }],
};

describe("deterministic business insight fixtures", () => {
  const insights = generateBusinessInsights(fixture);

  it.each(BUSINESS_INSIGHT_RULE_IDS)("fires the %s rule with explainable output", (ruleId) => {
    const insight = insights.find((candidate) => candidate.ruleId === ruleId);
    expect(insight).toBeDefined();
    expect(insight).toMatchObject({ comparisonPeriod: fixture.comparisonPeriod, ruleId });
    expect(insight?.observation.length).toBeGreaterThan(10);
    expect(insight?.supportingNumbers.length).toBeGreaterThanOrEqual(3);
    expect(insight?.suggestedExperiments.length).toBeGreaterThanOrEqual(2);
    expect(insight?.confidence.score).toBeGreaterThan(0);
    expect(insight?.confidence.basis.length).toBeGreaterThan(10);
  });

  it("is deterministic and does not emit rules below thresholds", () => {
    expect(generateBusinessInsights(fixture)).toEqual(insights);
    expect(generateBusinessInsights({
      ...fixture,
      current: { cartAdds: 0, checkouts: 0, conversionPercent: 0, orders: 0, productViews: 0, sessions: 0 },
      inventory: [],
      orders: { current: { paymentAttempts: 0, paymentFailures: 0, refunds: 0, settledOrders: 0 }, previous: fixture.orders.previous },
      products: [],
      sources: [],
    })).toEqual([]);
  });

  it("does not attribute product-level demand to one unavailable variant when another is available", () => {
    const result = generateBusinessInsights({
      ...fixture,
      inventory: [...fixture.inventory, { available: 5, id: "i3", label: "Moon Ring", productId: "p1", sku: "MOON-2", threshold: 2 }],
    });
    expect(result.some((insight) => insight.ruleId === "out_of_stock_demand")).toBe(false);
  });
});
