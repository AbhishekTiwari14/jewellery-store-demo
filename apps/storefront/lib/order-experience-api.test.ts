import { afterEach, describe, expect, it, vi } from "vitest";

import { orderFixture } from "../test/order-fixture";
import { getOrderConfirmation, trackPublicOrder } from "./order-experience-api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("order experience API client", () => {
  it("posts confirmation tokens without placing them in the API URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: orderFixture, success: true }), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const token = "a".repeat(43);

    await expect(getOrderConfirmation(token)).resolves.toEqual(orderFixture);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:4000/api/v1/orders/confirmation",
      expect.objectContaining({
        body: JSON.stringify({ token }),
        method: "POST",
      }),
    );
  });

  it("returns the API's generic tracking failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: "NOT_FOUND",
              message: "Order details could not be verified.",
            },
            success: false,
          }),
          { headers: { "Content-Type": "application/json" }, status: 404 },
        ),
      ),
    );

    await expect(
      trackPublicOrder({
        email: "wrong@example.test",
        orderNumber: "ORD-2026-ABCDEF1234",
      }),
    ).rejects.toThrow("Order details could not be verified.");
  });
});
