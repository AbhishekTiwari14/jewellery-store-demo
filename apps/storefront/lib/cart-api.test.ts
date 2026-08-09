import { afterEach, describe, expect, it, vi } from "vitest";

import { emptyCartFixture } from "../test/cart-fixture";
import { addCartItem } from "./cart-api";

describe("cart API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends credentials and never sends browser-derived commerce fields", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ data: emptyCartFixture, success: true }),
        { headers: { "Content-Type": "application/json" }, status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await addCartItem({
      quantity: 2,
      variantId: "65a000000000000000000003",
    });

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(request?.credentials).toBe("include");
    expect(JSON.parse(String(request?.body))).toEqual({
      quantity: 2,
      variantId: "65a000000000000000000003",
    });
    expect(String(request?.body)).not.toContain("price");
    expect(String(request?.body)).not.toContain("subtotal");
  });
});
