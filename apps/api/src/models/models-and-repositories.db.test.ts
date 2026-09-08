import { compare as comparePassword } from "bcryptjs";
import { createDefaultStorefrontMerchandising } from "@jewellery/config";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import mongoose, { Types } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  connectToDatabase,
  disconnectFromDatabase,
  isDatabaseConnected,
} from "../db/connection.js";
import {
  AdminSessionModel,
  AdminUserModel,
  AnalyticsEventModel,
  CartModel,
  CollectionModel,
  CronRunModel,
  InventoryItemModel,
  InventoryMovementModel,
  InventoryReservationModel,
  InsightModel,
  OrderModel,
  ProductModel,
  ReportModel,
  StorefrontConfigModel,
} from "../models/index.js";
import {
  AdminRepository,
  CatalogueRepository,
  DemoSeedRepository,
  InventoryRepository,
  OrderRepository,
} from "../repositories/index.js";
import { MediaRepository } from "../repositories/media-repository.js";
import { StorefrontConfigRepository } from "../repositories/storefront-config-repository.js";
import {
  DEMO_OWNER_EMAIL,
  DEMO_VIEWER_EMAIL,
  DEMO_VIEWER_PASSWORD,
} from "../seeds/demo-data.js";
import { DEMO_TEST_OWNER_PASSWORD } from "../test-support/demo-credentials.js";
import {
  deterministicObjectId,
  seedDemoData,
} from "../seeds/demo-seed-service.js";

let mongoServer: MongoMemoryServer | undefined;

const catalogueRepository = new CatalogueRepository();
const inventoryRepository = new InventoryRepository();
const orderRepository = new OrderRepository();
const adminRepository = new AdminRepository();
const mediaRepository = new MediaRepository();
const storefrontConfigRepository = new StorefrontConfigRepository();

function productInput(input: {
  brandId: Types.ObjectId;
  inventoryItemId: Types.ObjectId;
  name: string;
  sku: string;
  slug: string;
}) {
  return {
    brandId: input.brandId,
    category: "rings" as const,
    collectionIds: [new Types.ObjectId()],
    description: `${input.name} full product description.`,
    media: [
      {
        alt: input.name,
        url: "https://images.example.test/product.jpg",
      },
    ],
    name: input.name,
    shortDescription: `${input.name} short description.`,
    slug: input.slug,
    status: "published" as const,
    variants: [
      {
        colour: "Warm Gold",
        compareAtPricePaise: 2_500_000,
        finish: "High Polish",
        inventoryItemId: input.inventoryItemId,
        material: "18K Gold Vermeil",
        pricePaise: 2_000_000,
        size: "14",
        sku: input.sku,
        title: "Size 14",
        weightGrams: 4.2,
      },
    ],
  };
}

function orderInput(input: {
  brandId: Types.ObjectId;
  inventoryItemId: Types.ObjectId;
  orderNumber: string;
  productId: Types.ObjectId;
  variantId: Types.ObjectId;
}) {
  return {
    brandId: input.brandId,
    customerSnapshot: {
      email: "customer@example.test",
      name: "Demo Customer",
      phone: "+919000000099",
    },
    discountPaise: 100_000,
    items: [
      {
        imageUrl: "https://images.example.test/snapshot.jpg",
        inventoryItemId: input.inventoryItemId,
        lineTotalPaise: 4_000_000,
        productId: input.productId,
        productName: "Snapshot Ring",
        quantity: 2,
        sku: "SNAP-RING-14",
        unitPricePaise: 2_000_000,
        variant: {
          colour: "Warm Gold",
          finish: "High Polish",
          material: "18K Gold Vermeil",
          size: "14",
          title: "Size 14",
        },
        variantId: input.variantId,
      },
    ],
    orderNumber: input.orderNumber,
    shippingAddressSnapshot: {
      city: "Jaipur",
      line1: "42 Fictional Avenue",
      postalCode: "302001",
      recipientName: "Demo Customer",
      state: "Rajasthan",
    },
    shippingPaise: 50_000,
    subtotalPaise: 4_000_000,
    taxPaise: 0,
    totalPaise: 3_950_000,
  };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri("jewellery-step4-tests");
  const firstConnection = await connectToDatabase(uri);
  const cachedConnection = await connectToDatabase(uri);

  expect(cachedConnection).toBe(firstConnection);
  expect(isDatabaseConnected()).toBe(true);
  await new DemoSeedRepository().ensureIndexes();
}, 600_000);

afterEach(async () => {
  const database = mongoose.connection.db;

  if (database === undefined) {
    throw new Error("MongoDB test database is not connected.");
  }

  const collections = await database.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
  await disconnectFromDatabase();

  if (mongoServer !== undefined) {
    await mongoServer.stop();
  }
});

describe("core MongoDB models and repositories", () => {
  it("persists one normalized storefront configuration per brand and protects its media", async () => {
    const brandId = new Types.ObjectId();
    const image = "https://images.example.test/storefront-hero.jpg";
    const base = createDefaultStorefrontMerchandising({
      announcement: { enabled: true, text: "Insured delivery." },
      contact: {
        email: "care@example.test",
        phone: "+919000000001",
      },
    });
    const configuration = {
      ...base,
      heroCarousel: {
        ...base.heroCarousel,
        slides: [
          {
            alt: "Storefront campaign",
            desktopImage: image,
            enabled: true,
            id: "campaign",
            order: 0,
          },
        ],
      },
    };

    await storefrontConfigRepository.upsert(brandId.toString(), configuration);

    await expect(
      storefrontConfigRepository.findByBrandId(brandId.toString()),
    ).resolves.toMatchObject({ configuration });
    await expect(
      mediaRepository.isReferenced(brandId.toString(), image),
    ).resolves.toBe(true);
    await expect(
      StorefrontConfigModel.create({
        ...configuration,
        brandId,
        version: 1,
      }),
    ).rejects.toMatchObject({ code: 11_000 });
  });

  it("enforces collection slug uniqueness per brand", async () => {
    const brandId = new Types.ObjectId();
    const collection = {
      brandId,
      description: "A fictional premium collection.",
      name: "Unique Collection",
      slug: "unique-collection",
    };

    await catalogueRepository.createCollection(collection);

    await expect(
      catalogueRepository.createCollection({
        ...collection,
        name: "Duplicate Slug Collection",
      }),
    ).rejects.toMatchObject({ code: 11_000 });
  });

  it("enforces SKU uniqueness through the inventory repository", async () => {
    const brandId = new Types.ObjectId();
    const inventory = {
      brandId,
      lowStockThreshold: 2,
      onHand: 5,
      reserved: 0,
      sku: "UNIQUE-SKU-14",
      sourceKey: "unique-sku-first",
    };

    await inventoryRepository.createItemWithOpeningBalance(inventory);

    await expect(
      inventoryRepository.createItemWithOpeningBalance({
        ...inventory,
        sourceKey: "unique-sku-second",
      }),
    ).rejects.toMatchObject({ code: 11_000 });
  });

  it("enforces order number uniqueness per brand", async () => {
    const brandId = new Types.ObjectId();
    const baseOrder = orderInput({
      brandId,
      inventoryItemId: new Types.ObjectId(),
      orderNumber: "LNR-2026-000001",
      productId: new Types.ObjectId(),
      variantId: new Types.ObjectId(),
    });
    const baseLineItem = baseOrder.items[0];

    if (baseLineItem === undefined) {
      throw new Error("Order test fixture must contain a line item.");
    }

    await orderRepository.createOrder(baseOrder);

    await expect(
      orderRepository.createOrder({
        ...baseOrder,
        items: [
          {
            ...baseLineItem,
            productId: new Types.ObjectId(),
            variantId: new Types.ObjectId(),
          },
        ],
      }),
    ).rejects.toMatchObject({ code: 11_000 });
  });

  it("derives available inventory and rejects impossible reservations", async () => {
    const brandId = new Types.ObjectId();
    const item = await inventoryRepository.createItemWithOpeningBalance({
      brandId,
      lowStockThreshold: 3,
      onHand: 12,
      reserved: 5,
      sku: "STOCK-DERIVED-01",
      sourceKey: "stock-derived",
    });
    const availableFromDocument: unknown = item.get("available");

    expect(availableFromDocument).toBe(7);
    await expect(
      inventoryRepository.getAvailableBySku(brandId, "STOCK-DERIVED-01"),
    ).resolves.toBe(7);
    await expect(
      InventoryMovementModel.countDocuments({ inventoryItemId: item._id }),
    ).resolves.toBe(2);
    await expect(
      inventoryRepository.createItemWithOpeningBalance({
        brandId,
        lowStockThreshold: 3,
        onHand: 2,
        reserved: 3,
        sku: "STOCK-INVALID-01",
        sourceKey: "stock-invalid",
      }),
    ).rejects.toThrow("Reserved stock cannot exceed on-hand stock.");
  });

  it("rejects fractional paise", async () => {
    const brandId = new Types.ObjectId();
    const inventoryItem = await inventoryRepository.createItemWithOpeningBalance({
      brandId,
      lowStockThreshold: 1,
      onHand: 5,
      reserved: 0,
      sku: "FRACTIONAL-PAISE-01",
      sourceKey: "fractional-paise",
    });
    const baseProduct = productInput({
      brandId,
      inventoryItemId: inventoryItem._id,
      name: "Fractional Price Ring",
      sku: "FRACTIONAL-PAISE-01",
      slug: "fractional-price-ring",
    });
    const baseVariant = baseProduct.variants[0];

    if (baseVariant === undefined) {
      throw new Error("Product test fixture must contain a variant.");
    }

    await expect(
      catalogueRepository.createProduct({
        ...baseProduct,
        variants: [
          {
            ...baseVariant,
            pricePaise: 2_000_000.5,
          },
        ],
      }),
    ).rejects.toThrow("must be a safe integer");
  });

  it("rejects product variants without matching same-brand inventory", async () => {
    const inventoryItem = await inventoryRepository.createItemWithOpeningBalance({
      brandId: new Types.ObjectId(),
      lowStockThreshold: 1,
      onHand: 4,
      reserved: 0,
      sku: "REFERENCE-CHECK-01",
      sourceKey: "reference-check",
    });

    await expect(
      catalogueRepository.createProduct(
        productInput({
          brandId: new Types.ObjectId(),
          inventoryItemId: inventoryItem._id,
          name: "Invalid Reference Ring",
          sku: "REFERENCE-CHECK-01",
          slug: "invalid-reference-ring",
        }),
      ),
    ).rejects.toThrow("same-brand inventory item with the matching SKU");
  });

  it("rejects guessable cart IDs and sensitive analytics property keys", async () => {
    await expect(
      CartModel.create({
        brandId: new Types.ObjectId(),
        cartId: "guessable",
        expiresAt: new Date(Date.now() + 60_000),
      }),
    ).rejects.toThrow();

    await expect(
      AnalyticsEventModel.create({
        brandId: new Types.ObjectId(),
        name: "Product Viewed",
        occurredAt: new Date(),
        properties: [
          {
            key: "phoneNumber",
            stringValue: "+919000000099",
            valueType: "string",
          },
        ],
      }),
    ).rejects.toThrow("must not identify sensitive data");
  });

  it("requires explainable insight evidence and supports only inbox states", async () => {
    const period = { from: "2026-08-01", to: "2026-08-07" };
    const baseInsight = {
      brandId: new Types.ObjectId(),
      comparisonPeriod: { current: period, previous: { from: "2026-07-25", to: "2026-07-31" } },
      confidence: { basis: "100 product views provide a stable signal.", level: "high", score: 0.92 },
      generatedAt: new Date(),
      insightKey: "high_views_low_cart:product:test",
      observation: "A product received 100 views but only one cart addition.",
      periodEnd: new Date("2026-08-07T00:00:00.000Z"),
      periodStart: new Date("2026-08-01T00:00:00.000Z"),
      priority: "high",
      ruleId: "high_views_low_cart",
      subject: { id: "product-test", label: "Test Ring", type: "product" },
      suggestedExperiments: ["Test clearer sizing guidance."],
      supportingNumbers: [{ key: "views", label: "Views", unit: "count", value: 100 }],
      title: "High interest is not reaching cart",
    } as const;

    await expect(InsightModel.create(baseInsight)).resolves.toMatchObject({ status: "active" });
    await expect(
      InsightModel.create({ ...baseInsight, insightKey: "invalid-state", status: "acted_on" }),
    ).rejects.toThrow();
    await expect(
      InsightModel.create({ ...baseInsight, insightKey: "missing-evidence", supportingNumbers: [] }),
    ).rejects.toThrow("Insights require supporting numbers");
  });

  it("enforces idempotent report periods and ready snapshot invariants", async () => {
    const brandId = new Types.ObjectId();
    const reportKey = { brandId, periodEnd: new Date("2026-08-09T00:00:00.000Z"), periodStart: new Date("2026-08-03T00:00:00.000Z"), type: "weekly" as const };
    await ReportModel.create({ ...reportKey, status: "generating", version: 1 });
    await expect(ReportModel.create({ ...reportKey, status: "generating", version: 1 })).rejects.toMatchObject({ code: 11_000 });
    await expect(ReportModel.create({ brandId, periodEnd: new Date("2026-08-10T00:00:00.000Z"), periodStart: new Date("2026-08-10T00:00:00.000Z"), status: "ready", type: "daily", version: 1 })).rejects.toThrow("Ready reports require a generated snapshot");
    const ready = await ReportModel.create({
      brandId, generatedAt: new Date("2026-08-11T00:00:00.000Z"), periodEnd: new Date("2026-08-11T00:00:00.000Z"), periodStart: new Date("2026-08-11T00:00:00.000Z"), status: "ready", type: "daily", version: 1,
      snapshot: { comparisons: [], executiveSummary: "A stable daily report snapshot.", funnel: [], inventoryRisks: [], kpis: [], previousPeriod: { from: "2026-08-10", to: "2026-08-10" }, products: [], sources: [], timezone: "Asia/Kolkata", insights: [{ comparisonPeriod: { current: { from: "2026-08-11", to: "2026-08-11" }, previous: { from: "2026-08-10", to: "2026-08-10" } }, confidence: { basis: "Authoritative fixture evidence.", level: "high", score: 0.95 }, generatedAt: "2026-08-11T00:00:00.000Z", id: new Types.ObjectId().toString(), insightKey: "low_stock:i1", observation: "Inventory reached its low-stock threshold.", priority: "high", ruleId: "low_stock", status: "active", subject: { id: "i1", label: "Moon Ring", type: "inventory" }, suggestedExperiments: ["Review replenishment timing."], supportingNumbers: [{ key: "available", label: "Available", unit: "units", value: 1 }], title: "Stock is low" }] },
    });
    expect(ready.get("snapshot.insights.0.generatedAt")).toBe("2026-08-11T00:00:00.000Z");
  });

  it("enforces one cron run record per UTC scheduling day", async () => {
    const summary = { brandsFailed: 0, brandsProcessed: 0, reportEmailsSent: 0, reportsFailed: 0, reportsGenerated: 0, reservationsAlreadyProcessed: 0, reservationsReleased: 0, reservationsScanned: 0, rollupsGenerated: 0 };
    const run = { brandResults: [], runErrors: [], runKey: new Date("2026-08-11T00:00:00.000Z"), startedAt: new Date("2026-08-11T12:00:00.000Z"), status: "running" as const, summary };
    await CronRunModel.create(run);
    await expect(CronRunModel.create(run)).rejects.toMatchObject({ code: 11_000 });
  });

  it("prevents inventory ledger updates and deletes", async () => {
    const brandId = new Types.ObjectId();
    const inventoryItemId = new Types.ObjectId();
    const movement = await inventoryRepository.appendMovement({
      brandId,
      inventoryItemId,
      onHandAfter: 10,
      onHandDelta: 10,
      referenceId: "TEST-PURCHASE-1",
      referenceType: "purchase",
      reservedAfter: 0,
      reservedDelta: 0,
      sourceKey: "test-purchase-1",
      type: "purchase",
    });

    await expect(
      InventoryMovementModel.updateOne(
        { _id: movement._id },
        { $set: { note: "mutated" } },
      ),
    ).rejects.toThrow("immutable ledger records");
    await expect(
      InventoryMovementModel.deleteOne({ _id: movement._id }),
    ).rejects.toThrow("immutable ledger records");
  });

  it("preserves immutable order product and variant snapshots", async () => {
    const order = await orderRepository.createOrder(
      orderInput({
        brandId: new Types.ObjectId(),
        inventoryItemId: new Types.ObjectId(),
        orderNumber: "LNR-2026-000002",
        productId: new Types.ObjectId(),
        variantId: new Types.ObjectId(),
      }),
    );

    await expect(
      OrderModel.updateOne(
        { _id: order._id },
        { $set: { "items.0.productName": "Mutated Name" } },
        { runValidators: true },
      ).exec(),
    ).rejects.toThrow("Order snapshots and trusted totals are immutable.");
    const reloadedOrder = await OrderModel.findById(order._id).lean().exec();

    expect(reloadedOrder?.items[0]?.productName).toBe("Snapshot Ring");
    expect(reloadedOrder?.items[0]?.sku).toBe("SNAP-RING-14");
  });

  it("stores only a SHA-256 hash for opaque admin session tokens", async () => {
    const brandId = new Types.ObjectId();
    const adminUser = await adminRepository.createUser({
      brandId,
      email: "session-owner@example.test",
      name: "Session Owner",
      passwordHash: `$2b$12$${"a".repeat(53)}`,
      role: "owner",
    });
    const opaqueToken = "opaque-session-token-visible-only-to-the-test";
    const session = await adminRepository.createSession({
      adminUserId: adminUser._id,
      brandId,
      expiresAt: new Date(Date.now() + 60_000),
      opaqueToken,
    });
    const storedSession = await AdminSessionModel.findById(session._id)
      .select("+tokenHash")
      .lean()
      .exec();

    expect(storedSession?.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedSession?.tokenHash).not.toBe(opaqueToken);
    expect(AdminSessionModel.schema.path("opaqueToken")).toBeUndefined();
  });

  it("resets and reseeds the complete fictional demo dataset repeatably", async () => {
    const firstSummary = await seedDemoData({ demoMode: true, ownerPassword: DEMO_TEST_OWNER_PASSWORD, reset: true });
    const brandId = deterministicObjectId("brand:lunarae-jewellery-demo");
    const inventoryItem = await InventoryItemModel.findOne({ brandId })
      .lean()
      .exec();

    if (inventoryItem === null) {
      throw new Error("The first demo seed did not create inventory.");
    }

    await InventoryReservationModel.create({
      brandId,
      expiresAt: new Date(Date.now() + 60_000),
      inventoryItemId: inventoryItem._id,
      quantity: 1,
      referenceId: "demo-reset-checkout",
      referenceType: "checkout",
      reservationId: "demo-reset-reservation",
    });

    const secondSummary = await seedDemoData({ demoMode: true, ownerPassword: DEMO_TEST_OWNER_PASSWORD, reset: true });
    const products = await ProductModel.find({ brandId }).lean().exec();
    const inventoryCount = await InventoryItemModel.countDocuments({ brandId });
    const reservationCount = await InventoryReservationModel.countDocuments({
      brandId,
    });
    const variantInventoryIds = products.flatMap((product) =>
      product.variants.map((variant) => variant.inventoryItemId.toString()),
    );
    const owner = await AdminUserModel.findOne({ brandId, email: DEMO_OWNER_EMAIL })
      .select("+passwordHash")
      .lean()
      .exec();
    const viewer = await AdminUserModel.findOne({ brandId, email: DEMO_VIEWER_EMAIL }).select("+passwordHash").lean().exec();

    expect(firstSummary.collections).toBe(4);
    expect(secondSummary).toEqual(firstSummary);
    expect(secondSummary.products).toBe(16);
    expect(secondSummary.variants).toBe(32);
    expect(inventoryCount).toBe(32);
    expect(reservationCount).toBe(0);
    expect(products.flatMap((product) => product.variants)).toHaveLength(32);
    expect(new Set(variantInventoryIds).size).toBe(32);
    expect(owner?.passwordHash).not.toBe(DEMO_TEST_OWNER_PASSWORD);
    await expect(
      comparePassword(DEMO_TEST_OWNER_PASSWORD, owner?.passwordHash ?? ""),
    ).resolves.toBe(true);
    expect(viewer?.role).toBe("viewer");
    await expect(comparePassword(DEMO_VIEWER_PASSWORD, viewer?.passwordHash ?? "")).resolves.toBe(true);
  }, 120_000);

  it("blocks demo seed behavior when DEMO_MODE is disabled", async () => {
    await expect(seedDemoData({ demoMode: false, ownerPassword: DEMO_TEST_OWNER_PASSWORD, reset: true })).rejects.toThrow(
      "DEMO_MODE=true",
    );
    await expect(CollectionModel.countDocuments()).resolves.toBe(0);
  });
});
