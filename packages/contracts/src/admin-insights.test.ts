import { describe, expect, it } from "vitest";

import { adminInsightSchema, adminInsightStateBodySchema } from "./admin-insights.js";

const fixture = {
  comparisonPeriod: { current: { from: "2026-08-01", to: "2026-08-07" }, previous: { from: "2026-07-25", to: "2026-07-31" } },
  confidence: { basis: "One hundred product views support this rule.", level: "high", score: 0.9 },
  generatedAt: "2026-08-08T00:00:00.000Z", id: "507f1f77bcf86cd799439011", insightKey: "high_views_low_cart:p1",
  observation: "Moon Ring has high views and a low cart rate.", priority: "high", ruleId: "high_views_low_cart", status: "active",
  subject: { id: "p1", label: "Moon Ring", type: "product" },
  suggestedExperiments: ["Test clearer sizing content."],
  supportingNumbers: [{ key: "views", label: "Product views", unit: "count", value: 100 }], title: "High interest is not reaching cart",
};

describe("admin insight contracts", () => {
  it("requires explainable rule output", () => {
    expect(adminInsightSchema.parse(fixture)).toMatchObject({ priority: "high", ruleId: "high_views_low_cart", status: "active" });
    expect(() => adminInsightSchema.parse({ ...fixture, confidence: { level: "high", score: 0.9 } })).toThrow();
  });

  it("supports only active, dismissed and resolved inbox states", () => {
    for (const status of ["active", "dismissed", "resolved"]) expect(adminInsightStateBodySchema.parse({ status }).status).toBe(status);
    expect(() => adminInsightStateBodySchema.parse({ status: "acted_on" })).toThrow();
  });
});
