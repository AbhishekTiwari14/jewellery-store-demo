import { describe, expect, it } from "vitest";

import {
  adminCollectionInputSchema,
  adminProductInputSchema,
  adminProductVariantInputSchema,
} from "./admin-catalogue.js";

const variant = {
  colour: "Yellow Gold",
  finish: "Polished",
  isActive: true,
  material: "Gold vermeil",
  pricePaise: 129_900,
  sku: "RING-001",
  title: "Gold / Size 7",
  weightGrams: 4.2,
};

describe("admin catalogue contracts", () => {
  it("normalizes slugs and SKUs while retaining integer paise", () => {
    expect(adminProductVariantInputSchema.parse({ ...variant, sku: "ring-001" }).sku).toBe(
      "RING-001",
    );
    expect(
      adminCollectionInputSchema.parse({
        description: "A considered collection.",
        isFeatured: true,
        name: "Moonlit Forms",
        seo: {},
        slug: "Moonlit-Forms",
        sortOrder: 1,
      }).slug,
    ).toBe("moonlit-forms");
  });

  it("rejects duplicate SKUs and inventory quantity injection", () => {
    const base = {
      badges: [],
      category: "rings",
      collectionIds: [],
      description: "Long product description.",
      isFeatured: false,
      media: [],
      name: "Test Ring",
      seo: {},
      shortDescription: "Short description.",
      slug: "test-ring",
      tags: [],
    };
    expect(() =>
      adminProductInputSchema.parse({
        ...base,
        variants: [variant, { ...variant, title: "Second" }],
      }),
    ).toThrow(/SKUs must be unique/);
    expect(() =>
      adminProductInputSchema.parse({
        ...base,
        variants: [{ ...variant, onHand: 50 }],
      }),
    ).toThrow();
  });

  it("rejects compare-at prices below the selling price", () => {
    expect(() =>
      adminProductVariantInputSchema.parse({
        ...variant,
        compareAtPricePaise: 100_000,
      }),
    ).toThrow(/Compare-at price/);
  });
});
