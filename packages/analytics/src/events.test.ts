import { describe, expect, it } from "vitest";

import {
  ANALYTICS_EVENT_NAMES,
  clientAnalyticsEventNameSchema,
  sanitizeClientAnalyticsProperties,
} from "./events.js";

describe("ANALYTICS_EVENT_NAMES", () => {
  it("contains unique event names", () => {
    const eventNames = Object.values(ANALYTICS_EVENT_NAMES);

    expect(new Set(eventNames).size).toBe(eventNames.length);
  });

  it("rejects trusted event names from the browser allowlist", () => {
    expect(
      clientAnalyticsEventNameSchema.safeParse(
        ANALYTICS_EVENT_NAMES.ORDER_COMPLETED,
      ).success,
    ).toBe(false);
  });

  it("strips properties that are not explicitly safe for an event", () => {
    expect(
      sanitizeClientAnalyticsProperties(ANALYTICS_EVENT_NAMES.PRODUCT_VIEWED, {
        address: "must not survive",
        pricePaise: 1,
        productId: "64f1234567890abcdef12345",
        slug: "test-ring",
      }),
    ).toEqual({
      productId: "64f1234567890abcdef12345",
      slug: "test-ring",
    });
  });
});
