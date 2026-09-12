import { describe, expect, it } from "vitest";

import {
  productListQuerySchema,
  publicProductCardSchema,
  slugPathParametersSchema,
} from "./catalogue.js";

describe("catalogue contracts", () => {
  it("applies bounded pagination and sort defaults", () => {
    expect(productListQuerySchema.parse({})).toEqual({
      page: 1,
      pageSize: 12,
      sort: "featured",
    });
    expect(
      productListQuerySchema.parse({ page: "2", pageSize: "24" }),
    ).toMatchObject({ page: 2, pageSize: 24 });
    expect(() => productListQuerySchema.parse({ pageSize: "49" })).toThrow();
  });

  it("rejects invalid price ranges and unknown query fields", () => {
    expect(() =>
      productListQuerySchema.parse({
        maxPricePaise: "100",
        minPricePaise: "200",
      }),
    ).toThrow("Minimum price cannot exceed maximum price");
    expect(() =>
      productListQuerySchema.parse({ unexpected: "true" }),
    ).toThrow();
  });

  it("ignores blank optional controls submitted by native GET forms", () => {
    expect(
      productListQuerySchema.parse({
        badge: "",
        category: "rings",
        collection: "",
        colour: " ",
        featured: "",
        inStock: "",
        material: "",
        maxPricePaise: "",
        minPricePaise: "",
        q: "",
      }),
    ).toEqual({
      category: "rings",
      page: 1,
      pageSize: 12,
      sort: "featured",
    });
  });

  it("validates bounded, unique product ID batches", () => {
    const first = "65a000000000000000000001";
    const second = "65a000000000000000000002";
    expect(productListQuerySchema.parse({ ids: `${first},${second}` }).ids).toEqual([first, second]);
    expect(() => productListQuerySchema.parse({ ids: `${first},${first}` })).toThrow();
    expect(() => productListQuerySchema.parse({ ids: "not-an-id" })).toThrow();
    expect(() => productListQuerySchema.parse({ ids: first, q: "ring" })).toThrow();
  });

  it("validates slugs and strips no private product fields", () => {
    expect(slugPathParametersSchema.parse({ slug: "moonstone-ring" })).toEqual({
      slug: "moonstone-ring",
    });
    expect(() =>
      slugPathParametersSchema.parse({ slug: "../private" }),
    ).toThrow();
    expect(() =>
      publicProductCardSchema.parse({
        availability: "in_stock",
        badges: [],
        category: "rings",
        inventoryItemId: "private-id",
        media: { alt: "Ring", url: "https://images.example.test/ring.jpg" },
        name: "Moonstone Ring",
        price: { maxPricePaise: 200, minPricePaise: 200 },
        productId: "product-id",
        publishedAt: "2026-01-15T06:30:00.000Z",
        shortDescription: "A luminous ring.",
        slug: "moonstone-ring",
      }),
    ).toThrow();
  });
});
