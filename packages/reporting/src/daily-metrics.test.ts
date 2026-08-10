import { ANALYTICS_EVENT_NAMES } from "@jewellery/analytics";
import { describe, expect, it } from "vitest";

import { calculateDailyMetrics, percentageChange, type ReportingEvent, type ReportingOrder } from "./daily-metrics.js";

const events: readonly ReportingEvent[] = [
  { name: ANALYTICS_EVENT_NAMES.STORE_VIEWED, properties: { device: "mobile", source: "instagram" }, sessionId: "s1" },
  { name: ANALYTICS_EVENT_NAMES.STORE_VIEWED, properties: { device: "mobile", source: "instagram" }, sessionId: "s1" },
  { name: ANALYTICS_EVENT_NAMES.STORE_VIEWED, properties: {}, sessionId: "s2" },
  { name: ANALYTICS_EVENT_NAMES.PRODUCT_VIEWED, properties: { productId: "p1", slug: "moon-ring" }, sessionId: "s1" },
  { name: ANALYTICS_EVENT_NAMES.ADD_TO_CART, properties: { productId: "p1", quantity: 1, variantId: "v1" }, sessionId: "s1" },
  { name: ANALYTICS_EVENT_NAMES.CHECKOUT_STARTED, properties: { itemCount: 1 }, sessionId: "s1" },
  { name: ANALYTICS_EVENT_NAMES.COLLECTION_VIEWED, properties: { collectionId: "c1", slug: "moonlight" }, sessionId: "s2" },
];
const orders: readonly ReportingOrder[] = [
  { items: [{ lineTotalPaise: 125_000, productId: "p1", productName: "Moon Ring", quantity: 1 }], totalPaise: 130_000 },
  { items: [{ lineTotalPaise: 70_000, productId: "p2", productName: "Pearl Studs", quantity: 2 }], totalPaise: 70_000 },
];

describe("daily metric fixtures", () => {
  const result = calculateDailyMetrics(events, orders);

  it("calculates sessions, views, cart, checkout and conversion", () => {
    expect(result).toMatchObject({ cartAdds: 1, checkouts: 1, conversionPercent: 100, sessions: 2, views: 3 });
  });
  it("calculates authoritative orders, revenue and AOV in paise", () => {
    expect(result).toMatchObject({ aovPaise: 100_000, orders: 2, revenuePaise: 200_000 });
  });
  it("calculates product, collection, source and device breakdowns", () => {
    expect(result.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ dimension: "product", dimensionValue: "p1", metric: "orders", value: 1 }),
      expect.objectContaining({ dimension: "product", dimensionValue: "p2", metric: "revenue_paise", value: 70_000 }),
      expect.objectContaining({ dimension: "collection", dimensionValue: "c1", label: "moonlight", value: 1 }),
      expect.objectContaining({ dimension: "source", dimensionValue: "instagram", value: 1 }),
      expect.objectContaining({ dimension: "source", dimensionValue: "instagram", metric: "checkouts", value: 1 }),
      expect.objectContaining({ dimension: "source", dimensionValue: "direct", value: 1 }),
      expect.objectContaining({ dimension: "device", dimensionValue: "unknown", value: 1 }),
    ]));
  });
  it("calculates deterministic previous-period changes", () => {
    expect(percentageChange(120, 100)).toBe(20);
    expect(percentageChange(0, 0)).toBe(0);
    expect(percentageChange(1, 0)).toBeNull();
  });

  it("returns defined zero values for an empty deterministic fixture", () => {
    expect(calculateDailyMetrics([], [])).toMatchObject({
      aovPaise: 0,
      cartAdds: 0,
      checkouts: 0,
      conversionPercent: 0,
      orders: 0,
      revenuePaise: 0,
      sessions: 0,
      views: 0,
    });
  });
});
