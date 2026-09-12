import {
  ERROR_CODES,
  productListQuerySchema,
  type ProductListQuery,
} from "@jewellery/contracts";
import { describe, expect, it, vi } from "vitest";

import { BrandModel } from "../models/index.js";
import type { BrandConfigRepositoryPort } from "../repositories/brand-config-repository.js";
import type {
  PublicCatalogueRepositoryPort,
  PublicCollectionRecord,
  PublicProductRecord,
} from "../repositories/public-catalogue-repository.js";
import type { SearchProvider } from "../search/search-provider.js";
import { CatalogueService } from "./catalogue-service.js";

const collection: PublicCollectionRecord = {
  collectionId: "65a000000000000000000001",
  description: "A considered collection.",
  heroImageUrl: "https://images.example.test/collection.jpg",
  isFeatured: true,
  name: "Moonlit Forms",
  productCount: 1,
  seo: { title: "Moonlit Forms" },
  slug: "moonlit-forms",
};

const product: PublicProductRecord = {
  badges: ["Bestseller"],
  category: "rings",
  collectionIds: [collection.collectionId],
  description: "A complete public product description.",
  isFeatured: true,
  media: [
    {
      alt: "Moonstone ring",
      sortOrder: 0,
      url: "https://images.example.test/product.jpg",
    },
  ],
  name: "Moonstone Ring",
  productId: "65a000000000000000000002",
  publishedAt: new Date("2026-01-15T06:30:00.000Z"),
  seo: { description: "A luminous ring." },
  shortDescription: "A luminous ring.",
  slug: "moonstone-ring",
  tags: ["moonstone"],
  variants: [
    {
      colour: "Warm Gold",
      compareAtPricePaise: 4_500_000,
      finish: "High Polish",
      inStock: true,
      material: "18K Gold Vermeil",
      pricePaise: 3_850_000,
      size: "14",
      title: "Size 14",
      variantId: "65a000000000000000000003",
    },
  ],
};

function createBrandRepository(searchEnabled = true): BrandConfigRepositoryPort {
  return {
    findActiveBrand: async () =>
      new BrandModel({
        brandKey: "replaceable-brand",
        contact: { email: "care@example.test", phone: "+919000000001" },
        features: {
          analyticsEnabled: true,
          discountCodesEnabled: true,
          orderTrackingEnabled: true,
          searchEnabled,
        },
        name: "Replaceable Brand",
        theme: {
          accentColour: "#B8894A",
          backgroundColour: "#FAF7F2",
          bodyFontFamily: "Inter",
          headingFontFamily: "Georgia",
          primaryColour: "#241B18",
          secondaryColour: "#E9DED2",
          textColour: "#332925",
        },
      }),
  };
}

function createCatalogueRepository(): PublicCatalogueRepositoryPort {
  return {
    findCollectionBySlug: async (_brandId, slug) =>
      slug === collection.slug ? collection : null,
    findCollectionsByIds: async () => [collection],
    findProductBySlug: async (_brandId, slug) =>
      slug === product.slug ? product : null,
    listCollections: async () => [collection],
    listProducts: async () => ({
      facets: {
        categories: ["rings"],
        colours: ["Warm Gold"],
        materials: ["18K Gold Vermeil"],
        priceRange: {
          maxPricePaise: 3_850_000,
          minPricePaise: 3_850_000,
        },
      },
      items: [product],
      totalItems: 1,
    }),
  };
}

const defaultQuery = productListQuerySchema.parse({});

describe("CatalogueService", () => {
  it("maps repository data into public card and detail contracts", async () => {
    const service = new CatalogueService(
      createCatalogueRepository(),
      createBrandRepository(),
      { searchProductIds: async () => [] },
    );

    const list = await service.listProducts(defaultQuery);
    const detail = await service.getProduct(product.slug);

    expect(list.items[0]).toMatchObject({
      availability: "in_stock",
      name: product.name,
      price: { minPricePaise: 3_850_000 },
    });
    expect(list.items[0]).not.toHaveProperty("inventoryItemId");
    expect(detail.variants[0]).not.toHaveProperty("sku");
    expect(detail.collections[0]?.slug).toBe(collection.slug);
  });

  it("delegates text matching to the replaceable search provider", async () => {
    const searchProductIds = vi.fn(async () => [product.productId]);
    const repository = createCatalogueRepository();
    const listProducts = vi.spyOn(repository, "listProducts");
    const searchProvider: SearchProvider = { searchProductIds };
    const service = new CatalogueService(
      repository,
      createBrandRepository(),
      searchProvider,
    );
    const query: ProductListQuery = productListQuerySchema.parse({
      q: "moonstone",
      sort: "relevance",
    });

    await service.listProducts(query);

    expect(searchProductIds).toHaveBeenCalledWith(
      expect.objectContaining({ query: "moonstone" }),
    );
    expect(listProducts).toHaveBeenCalledWith(
      expect.objectContaining({ searchProductIds: [product.productId] }),
    );
  });

  it("rejects search when the active brand has disabled it", async () => {
    const service = new CatalogueService(
      createCatalogueRepository(),
      createBrandRepository(false),
      { searchProductIds: async () => [] },
    );

    await expect(
      service.listProducts(productListQuerySchema.parse({ q: "ring" })),
    ).rejects.toMatchObject({
      code: ERROR_CODES.BAD_REQUEST,
      statusCode: 400,
    });
    await expect(service.listProducts(
      productListQuerySchema.parse({ q: "ring" }),
      { allowDisabledSearch: true },
    )).resolves.toMatchObject({ items: [expect.objectContaining({ slug: "moonstone-ring" })] });
  });

  it("returns not-found errors for unpublished or unknown slugs", async () => {
    const service = new CatalogueService(
      createCatalogueRepository(),
      createBrandRepository(),
      { searchProductIds: async () => [] },
    );

    await expect(service.getCollection("missing")).rejects.toMatchObject({
      code: ERROR_CODES.NOT_FOUND,
      statusCode: 404,
    });
    await expect(service.getProduct("missing")).rejects.toMatchObject({
      code: ERROR_CODES.NOT_FOUND,
      statusCode: 404,
    });
  });
});
