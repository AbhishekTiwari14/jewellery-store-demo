import { createDefaultStorefrontMerchandising } from "@jewellery/config";
import { productListQuerySchema } from "@jewellery/contracts";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  connectToDatabase,
  disconnectFromDatabase,
} from "../db/connection.js";
import { seedDemoData } from "../seeds/demo-seed-service.js";
import { DEMO_TEST_OWNER_PASSWORD } from "../test-support/demo-credentials.js";
import { CatalogueService } from "../services/catalogue-service.js";
import { CollectionModel, ProductModel, StorefrontConfigModel } from "../models/index.js";
import { BrandConfigService } from "../services/brand-config-service.js";
import { StorefrontConfigRepository } from "./storefront-config-repository.js";
import { StorefrontConfigService } from "../services/storefront-config-service.js";

let mongoServer: MongoMemoryServer | undefined;
let catalogueService: CatalogueService;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectToDatabase(
    mongoServer.getUri("jewellery-step6-public-catalogue-tests"),
  );
  await seedDemoData({ demoMode: true, ownerPassword: DEMO_TEST_OWNER_PASSWORD, reset: true });
  catalogueService = new CatalogueService();
}, 600_000);

afterAll(async () => {
  await disconnectFromDatabase();

  if (mongoServer !== undefined) {
    await mongoServer.stop();
  }
});

describe("public catalogue repository and Mongo text search", () => {
  it("lists only public collections with product counts", async () => {
    const result = await catalogueService.listCollections();

    expect(result.items).toHaveLength(4);
    expect(result.items.every((collection) => collection.productCount === 4)).toBe(
      true,
    );
    expect(result.items[0]).not.toHaveProperty("brandId");
    expect(result.items[0]).not.toHaveProperty("deletedAt");
  });

  it("uses the free-cluster-compatible text provider for search", async () => {
    const result = await catalogueService.listProducts(
      productListQuerySchema.parse({
        q: "moonstone",
        sort: "relevance",
      }),
    );

    expect(result.items.map((product) => product.slug)).toContain(
      "luna-drop-earrings",
    );
  });

  it("combines collection, category, price, and stock filters", async () => {
    const result = await catalogueService.listProducts(
      productListQuerySchema.parse({
        category: "rings",
        collection: "celestial-lines",
        inStock: "true",
        maxPricePaise: "4000000",
        minPricePaise: "3000000",
        sort: "price-asc",
      }),
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      availability: "in_stock",
      slug: "astral-arc-ring",
    });
  });

  it("returns product detail without inventory identifiers or SKU", async () => {
    const detail = await catalogueService.getProduct("astral-arc-ring");

    expect(detail.variants).toHaveLength(2);
    expect(detail.variants[0]).not.toHaveProperty("inventoryItemId");
    expect(detail.variants[0]).not.toHaveProperty("sku");
    expect(detail.collections[0]?.slug).toBe("celestial-lines");
  });

  it("resolves selected product IDs in one public batch and excludes archived records", async () => {
    const all = await catalogueService.listProducts(productListQuerySchema.parse({ pageSize: "24" }));
    const first = all.items[0];
    const second = all.items[1];
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    if (first === undefined || second === undefined) return;
    const ids = `${first.productId},${second.productId}`;
    const selected = await catalogueService.listProducts(productListQuerySchema.parse({ ids, pageSize: "2" }));
    expect(selected.items.map((item) => item.productId).sort()).toEqual([first.productId, second.productId].sort());
    try {
      await ProductModel.updateOne({ _id: first.productId }, { $set: { status: "archived" } });
      const afterArchive = await catalogueService.listProducts(productListQuerySchema.parse({ ids, pageSize: "2" }));
      expect(afterArchive.items.map((item) => item.productId)).toEqual([second.productId]);
    } finally {
      await ProductModel.updateOne({ _id: first.productId }, { $set: { status: "published" } });
    }
  });

  it("reads public merchandising after publishing product and collection references", async () => {
    const brand = await new BrandConfigService().getPublicBrandConfig();
    const products = await catalogueService.listProducts(productListQuerySchema.parse({ pageSize: "2" }));
    const collections = await catalogueService.listCollections();
    const productId = products.items[0]?.productId;
    const collectionId = collections.items[0]?.collectionId;
    expect(productId).toBeDefined();
    expect(collectionId).toBeDefined();
    if (productId === undefined || collectionId === undefined) return;
    const repository = new StorefrontConfigRepository();
    const defaults = createDefaultStorefrontMerchandising({
      announcement: brand.content.announcement,
      contact: brand.contact,
    });
    try {
      await repository.upsert(brand.brandId, {
        ...defaults,
        featuredMerchandising: { collectionIds: [collectionId], productIds: [productId] },
      });
      const publicConfiguration = await new StorefrontConfigService(repository).getPublicConfiguration(brand);
      expect(publicConfiguration.featuredMerchandising).toEqual({
        collectionIds: [collectionId],
        productIds: [productId],
      });
      await Promise.all([
        ProductModel.updateOne({ _id: productId }, { $set: { status: "archived" } }),
        CollectionModel.updateOne({ _id: collectionId }, { $set: { deletedAt: new Date() } }),
      ]);
      const filtered = await new StorefrontConfigService(repository).getPublicConfiguration(brand);
      expect(filtered.featuredMerchandising).toEqual({ collectionIds: [], productIds: [] });
    } finally {
      await Promise.all([
        ProductModel.updateOne({ _id: productId }, { $set: { status: "published" } }),
        CollectionModel.updateOne({ _id: collectionId }, { $set: { deletedAt: null } }),
      ]);
      await StorefrontConfigModel.deleteOne({ brandId: brand.brandId });
    }
  });
});
