import { afterEach, describe, expect, it, vi } from "vitest";

import { submitGuestCheckout } from "./checkout-api";

const input = {
  address: {
    city: "Mumbai",
    countryCode: "IN" as const,
    line1: "14 Fictional Demo Avenue",
    postalCode: "400001",
    recipientName: "Demo Customer",
    state: "Maharashtra",
  },
  contact: {
    email: "demo.customer@example.test",
    name: "Demo Customer",
    phone: "+919876543210",
  },
  demoPaymentOutcome: "success" as const,
  idempotencyKey: "checkout_operation_0001",
};

const result = {
  currency: "INR" as const,
  discountPaise: 0,
  items: [
    {
      lineTotalPaise: 3_850_000,
      productName: "Moonstone Ring",
      quantity: 1,
      unitPricePaise: 3_850_000,
      variant: {
        colour: "Warm Gold",
        finish: "Polished",
        material: "18K Gold Vermeil",
        title: "Warm Gold",
      },
    },
  ],
  orderNumber: "ORD-2026-ABCDEF1234",
  orderStatus: "confirmed" as const,
  paymentStatus: "paid" as const,
  shippingPaise: 0,
  subtotalPaise: 3_850_000,
  taxPaise: 0,
  totalPaise: 3_850_000,
};

describe("checkout API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends only validated customer data and a demo provider instruction", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: result, success: true }), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await submitGuestCheckout(input);

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const body = JSON.parse(String(request?.body)) as Record<string, unknown>;
    expect(request?.credentials).toBe("include");
    expect(body).toEqual(input);
    expect(body).not.toHaveProperty("cartId");
    expect(body).not.toHaveProperty("paymentStatus");
    expect(body).not.toHaveProperty("totalPaise");
  });

  it("uses the API error message for stock and pricing conflicts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: "CONFLICT",
              message: "A cart item is no longer available.",
            },
            success: false,
          }),
          { headers: { "Content-Type": "application/json" }, status: 409 },
        ),
      ),
    );

    await expect(submitGuestCheckout(input)).rejects.toThrow(
      "A cart item is no longer available.",
    );
  });
});
