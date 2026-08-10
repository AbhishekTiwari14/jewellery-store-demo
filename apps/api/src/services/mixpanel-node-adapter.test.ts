import { ANALYTICS_EVENT_NAMES } from "@jewellery/analytics";
import { describe, expect, it, vi } from "vitest";

import { MixpanelNodeAdapter } from "./mixpanel-node-adapter.js";

describe("MixpanelNodeAdapter", () => {
  it("sends trusted events with token, distinct ID and idempotency ID", async () => {
    const request = vi.fn().mockResolvedValue(new Response("1", { status: 200 }));
    const adapter = new MixpanelNodeAdapter("project-token", request);

    await adapter.track({
      distinctId: "order:64f1234567890abcdef12345",
      eventId: "order-event-id",
      name: ANALYTICS_EVENT_NAMES.ORDER_COMPLETED,
      occurredAt: new Date("2026-08-10T10:00:00.000Z"),
      properties: { currency: "INR", totalPaise: 175_000 },
    });

    const init = request.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(request).toHaveBeenCalledWith("https://api.mixpanel.com/track", expect.any(Object));
    expect(JSON.parse(String(init?.body))).toEqual([
      {
        event: "Order Completed",
        properties: expect.objectContaining({
          $insert_id: "order-event-id",
          distinct_id: "order:64f1234567890abcdef12345",
          token: "project-token",
          totalPaise: 175_000,
        }),
      },
    ]);
  });
});
