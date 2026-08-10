import { ANALYTICS_EVENT_NAMES } from "@jewellery/analytics";
import { describe, expect, it } from "vitest";

import { clientAnalyticsEventInputSchema } from "./analytics.js";

const identifier = "9f1522d4-29d7-4c08-af84-8aa0a3808498";

describe("clientAnalyticsEventInputSchema", () => {
  it("accepts a typed client event", () => {
    expect(
      clientAnalyticsEventInputSchema.parse({
        anonymousId: identifier,
        eventId: "8c14c6d7-f43e-4fc5-93bf-09bddf89bcc2",
        name: ANALYTICS_EVENT_NAMES.STORE_VIEWED,
        properties: { path: "/" },
        sessionId: "71c47b0f-f25e-40d6-a7ea-41a0dce16fab",
      }).name,
    ).toBe(ANALYTICS_EVENT_NAMES.STORE_VIEWED);
  });

  it("rejects invalid and server-only names", () => {
    for (const name of ["Made Up Event", ANALYTICS_EVENT_NAMES.ORDER_COMPLETED]) {
      expect(
        clientAnalyticsEventInputSchema.safeParse({
          anonymousId: identifier,
          eventId: "8c14c6d7-f43e-4fc5-93bf-09bddf89bcc2",
          name,
          properties: {},
          sessionId: "71c47b0f-f25e-40d6-a7ea-41a0dce16fab",
        }).success,
      ).toBe(false);
    }
  });
});
