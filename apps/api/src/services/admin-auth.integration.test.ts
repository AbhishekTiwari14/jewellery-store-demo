import { hash } from "bcryptjs";
import { DEFAULT_STOREFRONT_CONTENT } from "@jewellery/config";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { Types } from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import { connectToDatabase, disconnectFromDatabase } from "../db/connection.js";
import { ADMIN_SESSION_COOKIE_NAME } from "../lib/admin-session-cookie.js";
import { createLogger } from "../lib/logger.js";
import {
  AdminAuthAuditModel,
  AdminCatalogueAuditModel,
  AdminConfigurationAuditModel,
  AdminSessionModel,
  AdminUserModel,
  BrandModel,
  CouponClaimModel,
  DiscountModel,
  InventoryItemModel,
  InventoryMovementModel,
  OrderModel,
  ProductModel,
} from "../models/index.js";
import { hashOpaqueSessionToken } from "../repositories/admin-repository.js";

const environment: ApiEnvironment = {
  corsAllowedOrigins: ["https://admin.example.test"],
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

const ownerCredentials = {
  email: "owner@admin.example.test",
  password: "OwnerPassword!2026",
};
const marketingCredentials = {
  email: "marketing@admin.example.test",
  password: "MarketingPassword!2026",
};
const fulfilmentCredentials = {
  email: "fulfilment@admin.example.test",
  password: "FulfilmentPassword!2026",
};

let mongoServer: MongoMemoryReplSet | undefined;
let app: ReturnType<typeof createApp>;
let brandId: Types.ObjectId;

function readSessionCookie(response: Readonly<{ headers: Record<string, unknown> }>): {
  cookie: string;
  token: string;
  raw: string;
} {
  const header = response.headers["set-cookie"];
  const raw = Array.isArray(header) ? header[0] : header;
  if (typeof raw !== "string") throw new Error("Expected an admin session cookie.");
  const cookie = raw.split(";", 1)[0];
  const token = cookie?.split("=", 2)[1];
  if (cookie === undefined || token === undefined) throw new Error("Invalid session cookie.");
  return { cookie, raw, token };
}

async function login(credentials = ownerCredentials) {
  const response = await request(app)
    .post("/api/v1/admin/auth/login")
    .set("Origin", "https://admin.example.test")
    .send(credentials)
    .expect(200);
  return { response, ...readSessionCookie(response) };
}

describe.sequential("admin authentication and RBAC", () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: "wiredTiger" },
    });
    await connectToDatabase(mongoServer.getUri("jewellery-step11-admin-tests"));
    await Promise.all([
      AdminAuthAuditModel.init(),
      AdminCatalogueAuditModel.init(),
      AdminConfigurationAuditModel.init(),
      AdminSessionModel.init(),
      AdminUserModel.init(),
      BrandModel.init(),
      CouponClaimModel.init(),
      DiscountModel.init(),
      InventoryItemModel.init(),
      InventoryMovementModel.init(),
      OrderModel.init(),
      ProductModel.init(),
    ]);
    app = createApp(environment, {
      databaseReadinessProbe: () => true,
      logger: createLogger(environment),
    });
  }, 600_000);

  beforeEach(async () => {
    await AdminAuthAuditModel.collection.deleteMany({});
    await AdminCatalogueAuditModel.collection.deleteMany({});
    await AdminConfigurationAuditModel.collection.deleteMany({});
    await AdminSessionModel.collection.deleteMany({});
    await AdminUserModel.collection.deleteMany({});
    await CouponClaimModel.collection.deleteMany({});
    await DiscountModel.collection.deleteMany({});
    await OrderModel.collection.deleteMany({});
    await ProductModel.collection.deleteMany({});
    await InventoryMovementModel.collection.deleteMany({});
    await InventoryItemModel.collection.deleteMany({});
    await BrandModel.collection.deleteMany({});

    brandId = new Types.ObjectId();
    await BrandModel.create({
      _id: brandId,
      brandKey: "admin-test-brand",
      contact: { email: "care@example.test", phone: "+919000000001" },
      name: "Admin Test Jewellery",
      theme: {
        accentColour: "#B8894A",
        backgroundColour: "#FAF7F2",
        bodyFontFamily: "Inter",
        headingFontFamily: "Georgia",
        primaryColour: "#241B18",
        secondaryColour: "#E9DED2",
        textColour: "#332925",
      },
    });
    await AdminUserModel.create([
      {
        brandId,
        email: ownerCredentials.email,
        name: "Test Owner",
        passwordHash: await hash(ownerCredentials.password, 4),
        role: "owner",
      },
      {
        brandId,
        email: marketingCredentials.email,
        name: "Test Marketer",
        passwordHash: await hash(marketingCredentials.password, 4),
        role: "marketing",
      },
      {
        brandId,
        email: fulfilmentCredentials.email,
        name: "Test Fulfilment",
        passwordHash: await hash(fulfilmentCredentials.password, 4),
        role: "fulfilment",
      },
    ]);
  });

  afterAll(async () => {
    await disconnectFromDatabase();
    await mongoServer?.stop();
  });

  it("logs in with a hashed opaque token, secure cookie, audit and last-used support", async () => {
    const { cookie, raw, response, token } = await login();

    expect(raw).toContain("HttpOnly");
    expect(raw).toContain("Secure");
    expect(raw).toContain("SameSite=Lax");
    expect(raw).toContain("Path=/");
    expect(response.body.data.user.role).toBe("owner");
    expect(response.body.data.permissions).toContain("admin.users.manage");

    const session = await AdminSessionModel.findOne()
      .select("+tokenHash lastUsedAt")
      .lean()
      .exec();
    expect(session?.tokenHash).toBe(hashOpaqueSessionToken(token));
    expect(JSON.stringify(session)).not.toContain(token);

    const beforeTouch = session?.lastUsedAt.getTime() ?? 0;
    await new Promise((resolve) => setTimeout(resolve, 5));
    await request(app)
      .get("/api/v1/admin/auth/session")
      .set("Cookie", cookie)
      .expect(200);
    const touched = await AdminSessionModel.findById(session?._id).lean().exec();
    expect(touched?.lastUsedAt.getTime()).toBeGreaterThan(beforeTouch);
    expect(await AdminAuthAuditModel.countDocuments({ event: "login_succeeded" })).toBe(1);
  });

  it("rotates a session atomically and rejects the previous token", async () => {
    const first = await login();
    const rotatedResponse = await request(app)
      .post("/api/v1/admin/auth/rotate")
      .set("Cookie", first.cookie)
      .send({})
      .expect(200);
    const rotated = readSessionCookie(rotatedResponse);

    expect(rotated.token).not.toBe(first.token);
    await request(app).get("/api/v1/admin/auth/session").set("Cookie", first.cookie).expect(401);
    await request(app).get("/api/v1/admin/auth/session").set("Cookie", rotated.cookie).expect(200);
    const session = await AdminSessionModel.findOne().select("+tokenHash rotatedAt").lean().exec();
    expect(session?.tokenHash).toBe(hashOpaqueSessionToken(rotated.token));
    expect(session?.rotatedAt).toBeInstanceOf(Date);
  });

  it("logs out by revoking the session and clearing its cookie", async () => {
    const authenticated = await login();
    const response = await request(app)
      .post("/api/v1/admin/auth/logout")
      .set("Cookie", authenticated.cookie)
      .send({})
      .expect(200);

    expect(response.headers["set-cookie"]?.[0]).toContain(`${ADMIN_SESSION_COOKIE_NAME}=`);
    await request(app).get("/api/v1/admin/auth/session").set("Cookie", authenticated.cookie).expect(401);
    expect(await AdminSessionModel.countDocuments({ revokedAt: { $ne: null } })).toBe(1);
    expect(await AdminAuthAuditModel.countDocuments({ event: "logout" })).toBe(1);
  });

  it("rejects expired and revoked sessions", async () => {
    const expired = await login();
    await AdminSessionModel.collection.updateOne(
      { tokenHash: hashOpaqueSessionToken(expired.token) },
      { $set: { expiresAt: new Date(Date.now() - 1_000) } },
    );
    await request(app).get("/api/v1/admin/auth/session").set("Cookie", expired.cookie).expect(401);
    expect(await AdminAuthAuditModel.countDocuments({ event: "session_expired" })).toBe(1);

    const revoked = await login();
    await AdminSessionModel.collection.updateOne(
      { tokenHash: hashOpaqueSessionToken(revoked.token) },
      { $set: { revokedAt: new Date() } },
    );
    await request(app).get("/api/v1/admin/auth/session").set("Cookie", revoked.cookie).expect(401);
    expect(await AdminAuthAuditModel.countDocuments({ event: "session_revoked" })).toBe(1);
  });

  it("denies a missing permission and records the forbidden access", async () => {
    const marketing = await login(marketingCredentials);
    const response = await request(app)
      .post("/api/v1/admin/auth/sessions/revoke-others")
      .set("Cookie", marketing.cookie)
      .send({})
      .expect(403);

    expect(response.body.error.code).toBe("FORBIDDEN");
    expect(
      await AdminAuthAuditModel.countDocuments({
        event: "access_forbidden",
        permission: "admin.sessions.revoke",
      }),
    ).toBe(1);
  });

  it("returns trusted order and derived inventory data for an owner overview", async () => {
    const inventoryItemId = new Types.ObjectId();
    const productId = new Types.ObjectId();
    const variantId = new Types.ObjectId();
    await InventoryItemModel.create({
      _id: inventoryItemId,
      brandId,
      lowStockThreshold: 1,
      onHand: 1,
      reserved: 1,
      sku: "ADMIN-LOW-01",
    });
    await ProductModel.create({
      _id: productId,
      brandId,
      category: "rings",
      description: "A test overview piece.",
      media: [{ alt: "Test ring", sortOrder: 0, url: "https://example.test/ring.jpg" }],
      name: "Overview Ring",
      shortDescription: "A test ring.",
      slug: "overview-ring",
      status: "published",
      variants: [
        {
          _id: variantId,
          colour: "Gold",
          finish: "Polished",
          inventoryItemId,
          isActive: true,
          material: "Gold vermeil",
          pricePaise: 129_900,
          size: "7",
          sku: "ADMIN-LOW-01",
          title: "Gold / Size 7",
          weightGrams: 4.2,
        },
      ],
    });
    await OrderModel.create({
      brandId,
      customerSnapshot: {
        email: "customer@example.test",
        name: "Overview Customer",
        phone: "+919876543210",
      },
      discountPaise: 0,
      fulfilmentStatus: "unfulfilled",
      items: [
        {
          inventoryItemId,
          lineTotalPaise: 129_900,
          productId,
          productName: "Overview Ring",
          quantity: 1,
          sku: "ADMIN-LOW-01",
          unitPricePaise: 129_900,
          variant: {
            colour: "Gold",
            finish: "Polished",
            material: "Gold vermeil",
            size: "7",
            title: "Gold / Size 7",
          },
          variantId,
        },
      ],
      orderNumber: "ORD-ADMIN-001",
      paymentStatus: "paid",
      shippingAddressSnapshot: {
        city: "Mumbai",
        countryCode: "IN",
        line1: "1 Test Avenue",
        postalCode: "400001",
        recipientName: "Overview Customer",
        state: "Maharashtra",
      },
      shippingPaise: 0,
      status: "confirmed",
      subtotalPaise: 129_900,
      taxPaise: 0,
      totalPaise: 129_900,
    });
    const owner = await login();

    const response = await request(app)
      .get("/api/v1/admin/overview")
      .set("Cookie", owner.cookie)
      .expect(200);

    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body.data.orders).toMatchObject({
      access: "granted",
      awaitingFulfilment: 1,
      paidOrderValuePaise: 129_900,
      totalOrders: 1,
    });
    expect(response.body.data.orders.recentOrders[0]).toMatchObject({
      customerName: "Overview Customer",
      orderNumber: "ORD-ADMIN-001",
    });
    expect(response.body.data.inventory).toMatchObject({
      access: "granted",
      availableUnits: 0,
      lowStockItems: 1,
      outOfStockItems: 1,
      reservedUnits: 1,
    });
    expect(response.body.data.inventory.alerts[0]).toMatchObject({
      available: 0,
      productName: "Overview Ring",
      sku: "ADMIN-LOW-01",
    });
    expect(response.body.data.analytics).toMatchObject({ access: "granted", conversionPercent: 0 });
  });

  it("returns section permission states without querying restricted data", async () => {
    const marketing = await login(marketingCredentials);
    const response = await request(app)
      .get("/api/v1/admin/overview")
      .set("Cookie", marketing.cookie)
      .expect(200);

    expect(response.body.data.orders).toEqual({ access: "forbidden" });
    expect(response.body.data.inventory).toEqual({ access: "forbidden" });
  });

  it("manages product and collection lifecycles without accepting inventory quantities", async () => {
    const owner = await login();
    const collectionResponse = await request(app)
      .post("/api/v1/admin/catalogue/collections")
      .set("Cookie", owner.cookie)
      .send({
        description: "A collection managed through the admin API.",
        heroImageUrl: "https://example.test/collection.jpg",
        isFeatured: true,
        name: "Admin Collection",
        seo: { title: "Admin Collection SEO" },
        slug: "admin-collection",
        sortOrder: 4,
      })
      .expect(201);
    const collectionId = String(collectionResponse.body.data.collectionId);
    await request(app)
      .post(`/api/v1/admin/catalogue/collections/${collectionId}/lifecycle`)
      .set("Cookie", owner.cookie)
      .send({ targetStatus: "published" })
      .expect(200);

    const productBody = {
      badges: ["New"],
      category: "rings",
      collectionIds: [collectionId],
      description: "A richly described managed jewellery product.",
      isFeatured: true,
      media: [
        {
          alt: "Admin managed ring",
          url: "https://example.test/admin-ring.jpg",
        },
      ],
      name: "Admin Managed Ring",
      seo: {
        description: "A premium search description.",
        title: "Admin Managed Ring SEO",
      },
      shortDescription: "A considered ring.",
      slug: "admin-managed-ring",
      tags: ["gold", "ring"],
      variants: [
        {
          colour: "Yellow Gold",
          compareAtPricePaise: 149_900,
          finish: "Polished",
          isActive: true,
          material: "Gold vermeil",
          pricePaise: 129_900,
          size: "7",
          sku: "ADMIN-RING-001",
          title: "Gold / Size 7",
          weightGrams: 4.2,
        },
      ],
    };
    const createResponse = await request(app)
      .post("/api/v1/admin/catalogue/products")
      .set("Cookie", owner.cookie)
      .send(productBody)
      .expect(201);
    const productId = String(createResponse.body.data.productId);
    const variantId = String(createResponse.body.data.variants[0].variantId);
    expect(createResponse.body.data.status).toBe("draft");
    expect(JSON.stringify(createResponse.body.data)).not.toMatch(
      /onHand|reserved|available|lowStockThreshold/,
    );
    const inventory = await InventoryItemModel.findOne({ sku: "ADMIN-RING-001" })
      .lean()
      .exec();
    expect(inventory).toMatchObject({ onHand: 0, reserved: 0 });

    await request(app)
      .post("/api/v1/admin/catalogue/products")
      .set("Cookie", owner.cookie)
      .send({ ...productBody, name: "Duplicate Slug", variants: [{ ...productBody.variants[0], sku: "ADMIN-RING-002" }] })
      .expect(409);
    await request(app)
      .put(`/api/v1/admin/catalogue/products/${productId}`)
      .set("Cookie", owner.cookie)
      .send({
        ...productBody,
        name: "Inventory Injection",
        variants: [{ ...productBody.variants[0], onHand: 50, variantId }],
      })
      .expect(400);
    await request(app)
      .put(`/api/v1/admin/catalogue/products/${productId}`)
      .set("Cookie", owner.cookie)
      .send({ ...productBody, variants: [] })
      .expect(400);

    const updateResponse = await request(app)
      .put(`/api/v1/admin/catalogue/products/${productId}`)
      .set("Cookie", owner.cookie)
      .send({
        ...productBody,
        name: "Admin Managed Ring Updated",
        variants: [{ ...productBody.variants[0], variantId }],
      })
      .expect(200);
    expect(updateResponse.body.data.name).toBe("Admin Managed Ring Updated");
    expect(await InventoryItemModel.findById(inventory?._id).lean().exec()).toMatchObject({
      onHand: 0,
      reserved: 0,
    });

    await request(app)
      .post(`/api/v1/admin/catalogue/products/${productId}/lifecycle`)
      .set("Cookie", owner.cookie)
      .send({ targetStatus: "published" })
      .expect(200);
    const duplicateResponse = await request(app)
      .post(`/api/v1/admin/catalogue/products/${productId}/duplicate`)
      .set("Cookie", owner.cookie)
      .send({})
      .expect(201);
    const duplicateProductId = String(duplicateResponse.body.data.productId);
    expect(duplicateResponse.body.data).toMatchObject({ status: "draft" });
    expect(duplicateResponse.body.data.slug).toMatch(/-copy/);
    expect(duplicateResponse.body.data.variants[0].sku).toMatch(/-COPY/);

    await request(app)
      .post(`/api/v1/admin/catalogue/products/${productId}/lifecycle`)
      .set("Cookie", owner.cookie)
      .send({ targetStatus: "archived" })
      .expect(200);
    await request(app)
      .post(`/api/v1/admin/catalogue/products/${productId}/lifecycle`)
      .set("Cookie", owner.cookie)
      .send({ targetStatus: "published" })
      .expect(409);

    const listResponse = await request(app)
      .get("/api/v1/admin/catalogue/products?q=Updated&page=1&pageSize=10")
      .set("Cookie", owner.cookie)
      .expect(200);
    expect(listResponse.body.data.pagination.totalItems).toBe(2);
    expect(
      listResponse.body.data.items.map(
        (item: Readonly<{ productId: string }>) => item.productId,
      ),
    ).toContain(productId);
    expect(
      await AdminCatalogueAuditModel.countDocuments({
        brandId,
        entityId: new Types.ObjectId(productId),
      }),
    ).toBeGreaterThanOrEqual(4);
    expect(
      await AdminCatalogueAuditModel.countDocuments({
        brandId,
        entityId: new Types.ObjectId(duplicateProductId),
      }),
    ).toBeGreaterThanOrEqual(2);
    await expect(
      AdminCatalogueAuditModel.updateOne(
        { brandId, entityId: new Types.ObjectId(productId) },
        { $set: { actorName: "Tampered actor" } },
      ).exec(),
    ).rejects.toThrow("Catalogue audit entries are immutable");
  });

  it("forbids catalogue management for fulfilment users", async () => {
    const fulfilment = await login(fulfilmentCredentials);
    const response = await request(app)
      .get("/api/v1/admin/catalogue/products")
      .set("Cookie", fulfilment.cookie)
      .expect(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
    expect(
      await AdminAuthAuditModel.countDocuments({
        event: "access_forbidden",
        permission: "catalogue.manage",
      }),
    ).toBe(1);
  });

  it("manages inventory through guarded actor-attributed ledger operations", async () => {
    const owner = await login();
    const fulfilment = await login(fulfilmentCredentials);
    const item = await InventoryItemModel.create({
      brandId,
      lowStockThreshold: 1,
      onHand: 2,
      reserved: 0,
      sku: "ADMIN-STOCK-001",
    });

    const listResponse = await request(app)
      .get("/api/v1/admin/inventory?q=ADMIN-STOCK&page=1&pageSize=20")
      .set("Cookie", owner.cookie)
      .expect(200);
    expect(listResponse.body.data.items).toHaveLength(1);
    expect(listResponse.body.data.items[0]).toMatchObject({
      available: 2,
      inventoryItemId: item._id.toString(),
      stockStatus: "in_stock",
    });

    await request(app)
      .post(`/api/v1/admin/inventory/${item._id.toString()}/adjustments`)
      .set("Cookie", owner.cookie)
      .send({
        delta: 1,
        onHand: 500,
        operationId: "admin_adjust_injection_01",
        reason: "Attempted direct field mutation.",
      })
      .expect(400);
    await request(app)
      .post(`/api/v1/admin/inventory/${item._id.toString()}/adjustments`)
      .set("Cookie", owner.cookie)
      .send({
        delta: -3,
        operationId: "admin_adjust_negative_01",
        reason: "Verified count would be invalid.",
      })
      .expect(409);

    const adjustmentResponse = await request(app)
      .post(`/api/v1/admin/inventory/${item._id.toString()}/adjustments`)
      .set("Cookie", owner.cookie)
      .send({
        delta: 2,
        operationId: "admin_adjust_valid_001",
        reason: "Verified two units from the showroom return.",
      })
      .expect(200);
    expect(adjustmentResponse.body.data).toMatchObject({
      changed: true,
      item: { available: 4, onHand: 4, reserved: 0 },
    });

    await request(app)
      .patch(`/api/v1/admin/inventory/${item._id.toString()}/threshold`)
      .set("Cookie", owner.cookie)
      .send({
        lowStockThreshold: 4,
        operationId: "admin_threshold_injection_01",
        reason: "Attempted direct reservation mutation.",
        reserved: 50,
      })
      .expect(400);
    const thresholdResponse = await request(app)
      .patch(`/api/v1/admin/inventory/${item._id.toString()}/threshold`)
      .set("Cookie", owner.cookie)
      .send({
        lowStockThreshold: 4,
        operationId: "admin_threshold_valid_001",
        reason: "Raised reorder point after demand review.",
      })
      .expect(200);
    expect(thresholdResponse.body.data.item).toMatchObject({
      lowStockThreshold: 4,
      stockStatus: "low_stock",
    });
    const lowStockResponse = await request(app)
      .get("/api/v1/admin/inventory?stockStatus=low_stock&page=1&pageSize=20")
      .set("Cookie", owner.cookie)
      .expect(200);
    expect(lowStockResponse.body.data.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ inventoryItemId: item._id.toString() }),
      ]),
    );

    const movementsResponse = await request(app)
      .get(`/api/v1/admin/inventory/${item._id.toString()}/movements?page=1&pageSize=20`)
      .set("Cookie", owner.cookie)
      .expect(200);
    expect(movementsResponse.body.data.pagination.totalItems).toBe(2);
    expect(movementsResponse.body.data.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorName: "Test Owner",
          reason: "Verified two units from the showroom return.",
          type: "manual_adjustment",
        }),
        expect.objectContaining({
          actorName: "Test Owner",
          lowStockThresholdAfter: 4,
          type: "threshold_change",
        }),
      ]),
    );
    await request(app)
      .get("/api/v1/admin/inventory/export.csv?q=ADMIN-STOCK")
      .set("Cookie", owner.cookie)
      .expect("Content-Type", /text\/csv/)
      .expect(200)
      .expect((response) => {
        expect(response.text).toContain("ADMIN-STOCK-001");
      });

    await request(app)
      .get("/api/v1/admin/inventory")
      .set("Cookie", fulfilment.cookie)
      .expect(200);
    await request(app)
      .post(`/api/v1/admin/inventory/${item._id.toString()}/adjustments`)
      .set("Cookie", fulfilment.cookie)
      .send({
        delta: 1,
        operationId: "fulfilment_adjust_forbidden_01",
        reason: "This role must not adjust stock.",
      })
      .expect(403);

    expect(
      await InventoryMovementModel.countDocuments({ inventoryItemId: item._id }),
    ).toBe(2);
  });

  it("enforces discount, content and private settings permission boundaries", async () => {
    const marketing = await login(marketingCredentials);
    const fulfilment = await login(fulfilmentCredentials);
    const owner = await login(ownerCredentials);

    await request(app)
      .post("/api/v1/admin/media?context=product")
      .set("Content-Type", "image/png")
      .set("Cookie", fulfilment.cookie)
      .send(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      .expect(403);

    await request(app)
      .post("/api/v1/admin/media?context=product")
      .set("Content-Type", "image/png")
      .set("Cookie", marketing.cookie)
      .send(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      .expect(503);

    const created = await request(app)
      .post("/api/v1/admin/discounts")
      .set("Cookie", marketing.cookie)
      .send({
        active: true,
        code: "STEP16_20",
        description: "Twenty percent off for the Step 16 integration test.",
        discountType: "percentage",
        maximumDiscountPaise: 50_000,
        minimumOrderPaise: 100_000,
        name: "Step 16 twenty percent",
        percentageBps: 2_000,
        restrictions: { categories: [], collectionIds: [], productIds: [] },
        usageLimit: 25,
      })
      .expect(201);
    expect(created.body.data).toMatchObject({ code: "STEP16_20", redeemedCount: 0 });

    const list = await request(app)
      .get("/api/v1/admin/discounts?page=1&pageSize=20&q=STEP16")
      .set("Cookie", marketing.cookie)
      .expect(200);
    expect(list.body.data.pagination.totalItems).toBe(1);

    await request(app)
      .put("/api/v1/admin/content")
      .set("Cookie", marketing.cookie)
      .send({
        ...DEFAULT_STOREFRONT_CONTENT,
        announcement: {
          enabled: true,
          text: "A securely managed Step 16 announcement.",
        },
      })
      .expect(200);

    await request(app)
      .get("/api/v1/admin/settings")
      .set("Cookie", marketing.cookie)
      .expect(403);
    await request(app)
      .get("/api/v1/admin/discounts?page=1&pageSize=20")
      .set("Cookie", fulfilment.cookie)
      .expect(403);

    const settings = await request(app)
      .put("/api/v1/admin/settings")
      .set("Cookie", owner.cookie)
      .send({
        contact: { email: "owner-reports@example.test", phone: "+919000000001" },
        features: {
          analyticsEnabled: false,
          discountCodesEnabled: true,
          orderTrackingEnabled: true,
          searchEnabled: true,
        },
        legalName: "Admin Test Jewellery Private Limited",
        name: "Admin Test Jewellery",
        reportRecipients: ["owner-reports@example.test"],
        seo: {
          description: "Admin-managed jewellery for integration testing.",
          title: "Admin Test Jewellery",
        },
        tagline: "Private operational settings test.",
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
      })
      .expect(200);
    expect(settings.body.data.reportRecipients).toEqual([
      "owner-reports@example.test",
    ]);
    expect(await AdminConfigurationAuditModel.countDocuments({ brandId })).toBe(3);
  });

  it("rate limits repeated failed login attempts", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app)
        .post("/api/v1/admin/auth/login")
        .send({ email: ownerCredentials.email, password: "WrongPassword!" })
        .expect(401);
    }
    const response = await request(app)
      .post("/api/v1/admin/auth/login")
      .send({ email: ownerCredentials.email, password: "WrongPassword!" })
      .expect(429);
    expect(response.body.error.code).toBe("RATE_LIMITED");
    expect(await AdminAuthAuditModel.countDocuments({ event: "login_failed" })).toBe(5);
  });
});
