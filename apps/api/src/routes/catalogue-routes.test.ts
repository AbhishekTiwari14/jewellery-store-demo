import { DEFAULT_STOREFRONT_CONTENT, type BrandConfig } from "@jewellery/config";
import {
  ERROR_CODES,
  publicCollectionDetailSchema,
  publicCollectionListSchema,
  publicCollectionSummarySchema,
  publicProductDetailSchema,
  publicProductListSchema,
  type ProductListQuery,
} from "@jewellery/contracts";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import { createLogger } from "../lib/logger.js";
import type { PublicCatalogueServicePort } from "../services/catalogue-service.js";

const environment: ApiEnvironment = {
  corsAllowedOrigins: ["https://store.example.test"],
  demoMode: true,
  paymentMode: "demo",
  logLevel: "silent",
  mongodbUri: "mongodb://127.0.0.1:27017/jewellery-test",
  nodeEnvironment: "test",
  orderAccessTokenSecret: "test-order-access-secret-with-at-least-32-characters",
  port: 4000,
  rateLimitMax: 1_000,
  rateLimitWindowMs: 60_000,
  storefrontUrl: "https://store.example.test",
  trustProxyHops: 0,
};

const brandConfig: BrandConfig = {
  brandId: "65a000000000000000000000",
  contact: { email: "care@example.test", phone: "+919000000001" },
  content: DEFAULT_STOREFRONT_CONTENT,
  currency: "INR",
  features: {
    analyticsEnabled: true,
    discountCodesEnabled: true,
    orderTrackingEnabled: true,
    searchEnabled: true,
  },
  locale: "en-IN",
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
  timezone: "Asia/Kolkata",
};

const collection = publicCollectionDetailSchema.parse({
  collectionId: "65a000000000000000000001",
  description: "A considered collection.",
  heroImageUrl: "https://images.example.test/collection.jpg",
  isFeatured: true,
  name: "Moonlit Forms",
  productCount: 1,
  seo: { title: "Moonlit Forms" },
  slug: "moonlit-forms",
});
const collectionSummary = publicCollectionSummarySchema.parse({
  collectionId: collection.collectionId,
  description: collection.description,
  heroImageUrl: collection.heroImageUrl,
  isFeatured: collection.isFeatured,
  name: collection.name,
  productCount: collection.productCount,
  slug: collection.slug,
});
const productCard = {
  availability: "in_stock",
  badges: ["Bestseller"],
  category: "rings",
  media: {
    alt: "Moonstone ring",
    url: "https://images.example.test/product.jpg",
  },
  name: "Moonstone Ring",
  price: {
    maxPricePaise: 3_850_000,
    minCompareAtPricePaise: 4_500_000,
    minPricePaise: 3_850_000,
  },
  productId: "65a000000000000000000002",
  publishedAt: "2026-01-15T06:30:00.000Z",
  shortDescription: "A luminous ring.",
  slug: "moonstone-ring",
} as const;
const productList = publicProductListSchema.parse({
  facets: {
    categories: ["rings"],
    colours: ["Warm Gold"],
    materials: ["18K Gold Vermeil"],
    priceRange: { maxPricePaise: 3_850_000, minPricePaise: 3_850_000 },
  },
  items: [productCard],
  pagination: { page: 1, pageSize: 12, totalItems: 1, totalPages: 1 },
});
const productDetail = publicProductDetailSchema.parse({
  ...productCard,
  collections: [
    {
      collectionId: collection.collectionId,
      name: collection.name,
      slug: collection.slug,
    },
  ],
  description: "A complete public description.",
  media: [productCard.media],
  seo: { description: "A luminous ring." },
  tags: ["moonstone"],
  variants: [
    {
      availability: "in_stock",
      colour: "Warm Gold",
      compareAtPricePaise: 4_500_000,
      finish: "High Polish",
      material: "18K Gold Vermeil",
      pricePaise: 3_850_000,
      size: "14",
      title: "Size 14",
      variantId: "65a000000000000000000003",
    },
  ],
});

function createTestApp(service: PublicCatalogueServicePort) {
  return createApp(environment, {
    catalogueService: service,
    databaseReadinessProbe: () => true,
    loadBrandConfig: async () => brandConfig,
    logger: createLogger(environment),
  });
}

function createService(
  captureQuery?: (query: ProductListQuery) => void,
): PublicCatalogueServicePort {
  return {
    getCollection: async () => collection,
    getProduct: async () => productDetail,
    listCollections: async () =>
      publicCollectionListSchema.parse({ items: [collectionSummary] }),
    listProducts: async (query) => {
      captureQuery?.(query);
      return productList;
    },
  };
}

describe("public catalogue routes", () => {
  it("returns public collection list and detail envelopes", async () => {
    const app = createTestApp(createService());
    const listResponse = await request(app)
      .get("/api/v1/collections")
      .expect(200);
    const detailResponse = await request(app)
      .get("/api/v1/collections/moonlit-forms")
      .expect(200);

    expect(listResponse.body.data.items[0].slug).toBe("moonlit-forms");
    expect(detailResponse.body.data.seo.title).toBe("Moonlit Forms");
  });

  it("validates and normalises product filters before the service", async () => {
    let receivedQuery: ProductListQuery | undefined;
    const app = createTestApp(
      createService((query) => {
        receivedQuery = query;
      }),
    );

    const response = await request(app)
      .get(
        "/api/v1/products?category=rings&inStock=true&page=2&pageSize=24&sort=price-asc",
      )
      .expect(200);

    expect(response.body.data.items[0]).not.toHaveProperty("inventoryItemId");
    expect(receivedQuery).toMatchObject({
      category: "rings",
      inStock: true,
      page: 2,
      pageSize: 24,
      sort: "price-asc",
    });
  });

  it("ignores blank controls from a native filter-form submission", async () => {
    let receivedQuery: ProductListQuery | undefined;
    const app = createTestApp(
      createService((query) => {
        receivedQuery = query;
      }),
    );

    await request(app)
      .get(
        "/api/v1/products?category=rings&material=&colour=&inStock=&q=&sort=featured",
      )
      .expect(200);

    expect(receivedQuery).toEqual({
      category: "rings",
      page: 1,
      pageSize: 12,
      sort: "featured",
    });
  });

  it("returns shared validation errors for unsafe catalogue input", async () => {
    const app = createTestApp(createService());
    const badRange = await request(app)
      .get("/api/v1/products?minPricePaise=200&maxPricePaise=100")
      .expect(400);
    const badSlug = await request(app)
      .get("/api/v1/products/NOT_VALID")
      .expect(400);

    expect(badRange.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(badSlug.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });

  it("accepts a bounded batch of featured product IDs and rejects duplicates", async () => {
    let receivedQuery: ProductListQuery | undefined;
    const app = createTestApp(createService((query) => { receivedQuery = query; }));
    const first = "65a000000000000000000002";
    const second = "65a000000000000000000003";
    await request(app).get(`/api/v1/products?ids=${first},${second}&pageSize=2`).expect(200);
    expect(receivedQuery?.ids).toEqual([first, second]);
    const duplicate = await request(app).get(`/api/v1/products?ids=${first},${first}`).expect(400);
    expect(duplicate.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });

  it("returns public product detail without stock internals", async () => {
    const app = createTestApp(createService());
    const response = await request(app)
      .get("/api/v1/products/moonstone-ring")
      .expect(200);

    expect(response.body.data.name).toBe("Moonstone Ring");
    expect(response.body.data.variants[0]).not.toHaveProperty("sku");
    expect(response.body.data.variants[0]).not.toHaveProperty(
      "inventoryItemId",
    );
  });
});
