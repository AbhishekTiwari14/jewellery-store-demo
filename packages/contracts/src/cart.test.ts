import { describe, expect, it } from "vitest";

import {
  addCartItemBodySchema,
  publicCartSchema,
  updateCartItemBodySchema,
} from "./cart.js";

const variantId = "65a000000000000000000003";

describe("cart contracts", () => {
  it("accepts only variant identity and bounded quantity from the browser", () => {
    expect(addCartItemBodySchema.parse({ quantity: 2, variantId })).toEqual({
      quantity: 2,
      variantId,
    });
    expect(() =>
      addCartItemBodySchema.parse({
        pricePaise: 1,
        quantity: 2,
        variantId,
      }),
    ).toThrow();
    expect(() => updateCartItemBodySchema.parse({ quantity: 100 })).toThrow();
  });

  it("models recalculated valid and invalid cart lines", () => {
    const cart = publicCartSchema.parse({
      currency: "INR",
      hasInvalidItems: true,
      itemCount: 3,
      items: [
        {
          image: {
            alt: "Moonstone ring",
            url: "https://images.example.test/ring.jpg",
          },
          lineTotalPaise: 7_700_000,
          name: "Moonstone Ring",
          productId: "65a000000000000000000002",
          quantity: 2,
          slug: "moonstone-ring",
          status: "available",
          unitPricePaise: 3_850_000,
          variant: { title: "Size 14" },
          variantId,
        },
        {
          message: "This piece is no longer available.",
          name: "Unavailable jewellery item",
          productId: "65a000000000000000000004",
          quantity: 1,
          status: "unavailable",
          variant: { title: "Unavailable variant" },
          variantId: "65a000000000000000000005",
        },
      ],
      subtotalPaise: 7_700_000,
    });

    expect(cart.subtotalPaise).toBe(7_700_000);
    expect(cart.items[1]?.unitPricePaise).toBeUndefined();
  });
});
