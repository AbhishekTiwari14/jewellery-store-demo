import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { Types } from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import {
  connectToDatabase,
  disconnectFromDatabase,
} from "../db/connection.js";
import { createLogger } from "../lib/logger.js";
import {
  BrandModel,
  CartModel,
  InventoryItemModel,
  InventoryMovementModel,
  InventoryReservationModel,
  OrderModel,
  ProductModel,
} from "../models/index.js";

const cartId = "checkout-cart-id-000000000000000000000000";
const checkoutCookie = `jewellery_cart_id=${cartId}`;
const now = new Date("2026-08-09T12:00:00.000Z");
const environment: ApiEnvironment = {
  corsAllowedOrigins: ["https://store.example.test"],
  demoMode: true,
  logLevel: "silent",
  mongodbUri: "mongodb://127.0.0.1:27017/jewellery-test",
  nodeEnvironment: "test",
  port: 4000,
  rateLimitMax: 1_000,
  rateLimitWindowMs: 60_000,
  trustProxyHops: 0,
};

let mongoServer: MongoMemoryReplSet | undefined;
let app: ReturnType<typeof createApp>;
let brandId: Types.ObjectId;
let inventoryItemId: Types.ObjectId;
let productId: Types.ObjectId;
let variantId: Types.ObjectId;

function checkoutBody(
  demoPaymentOutcome: "cancel" | "failure" | "pending" | "success",
  idempotencyKey = `checkout_${demoPaymentOutcome}_operation_0001`,
) {
  return {
    address: {
      city: "Mumbai",
      countryCode: "IN",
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
    demoPaymentOutcome,
    idempotencyKey,
  };
}

function postCheckout(body: object) {
  return request(app)
    .post("/api/v1/checkout")
    .set("Cookie", checkoutCookie)
    .send(body);
}

beforeAll(async () => {
  mongoServer = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  await connectToDatabase(mongoServer.getUri("jewellery-step9-checkout-tests"));
  await Promise.all([
    BrandModel.init(),
    CartModel.init(),
    InventoryItemModel.init(),
    InventoryMovementModel.init(),
    InventoryReservationModel.init(),
    OrderModel.init(),
    ProductModel.init(),
  ]);
  app = createApp(environment, {
    databaseReadinessProbe: () => true,
    logger: createLogger(environment),
  });
}, 600_000);

beforeEach(async () => {
  await InventoryReservationModel.collection.deleteMany({});
  await InventoryMovementModel.collection.deleteMany({});
  await OrderModel.collection.deleteMany({});
  await CartModel.collection.deleteMany({});
  await ProductModel.collection.deleteMany({});
  await InventoryItemModel.collection.deleteMany({});
  await BrandModel.collection.deleteMany({});

  brandId = new Types.ObjectId();
  inventoryItemId = new Types.ObjectId();
  productId = new Types.ObjectId();
  variantId = new Types.ObjectId();
  await BrandModel.create({
    _id: brandId,
    brandKey: "checkout-test-brand",
    contact: { email: "care@example.test", phone: "+919000000001" },
    name: "Checkout Test Jewellery",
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
  await InventoryItemModel.create({
    _id: inventoryItemId,
    brandId,
    lowStockThreshold: 1,
    onHand: 2,
    reserved: 0,
    sku: "CHECKOUT-RING-14",
  });
  await InventoryMovementModel.create({
    brandId,
    inventoryItemId,
    onHandAfter: 2,
    onHandDelta: 2,
    referenceId: "CHECKOUT-RING-14",
    referenceType: "seed",
    reservedAfter: 0,
    reservedDelta: 0,
    sourceKey: "checkout-opening-balance",
    type: "purchase",
  });
  await ProductModel.create({
    _id: productId,
    brandId,
    category: "rings",
    collectionIds: [],
    description: "A fictional ring used only for checkout integration tests.",
    isFeatured: true,
    media: [
      {
        alt: "Checkout test ring",
        sortOrder: 0,
        url: "https://images.example.test/checkout-ring.jpg",
      },
    ],
    name: "Checkout Test Ring",
    publishedAt: new Date(now.getTime() - 60_000),
    shortDescription: "A checkout test ring.",
    slug: "checkout-test-ring",
    status: "published",
    variants: [
      {
        _id: variantId,
        colour: "Warm Gold",
        finish: "High Polish",
        inventoryItemId,
        isActive: true,
        material: "18K Gold Vermeil",
        pricePaise: 2_500_000,
        size: "14",
        sku: "CHECKOUT-RING-14",
        title: "Size 14",
        weightGrams: 4.2,
      },
    ],
  });
  await CartModel.create({
    brandId,
    cartId,
    expiresAt: new Date(Date.now() + 60_000),
    items: [{ productId, quantity: 1, variantId }],
  });
});

afterAll(async () => {
  await disconnectFromDatabase();
  if (mongoServer !== undefined) await mongoServer.stop();
});

describe("guest checkout API integration", () => {
  it("creates one paid order and consumes stock only once across retries", async () => {
    const body = checkoutBody("success");
    const first = await postCheckout(body).expect(200);
    const second = await postCheckout(body).expect(200);
    const inventory = await InventoryItemModel.findById(inventoryItemId)
      .lean()
      .exec();
    const order = await OrderModel.findOne({ brandId }).lean().exec();
    const cart = await CartModel.findOne({ cartId }).lean().exec();

    expect(first.body.data).toMatchObject({
      discountPaise: 0,
      orderStatus: "confirmed",
      paymentStatus: "paid",
      shippingPaise: 0,
      subtotalPaise: 2_500_000,
      taxPaise: 0,
      totalPaise: 2_500_000,
    });
    expect(first.body.data.orderNumber).toMatch(/^ORD-\d{4}-[A-F0-9]{10}$/);
    expect(second.body.data.orderNumber).toBe(first.body.data.orderNumber);
    const mismatchedRetry = await postCheckout({
      ...body,
      contact: { ...body.contact, name: "Different Demo Customer" },
    }).expect(409);
    expect(mismatchedRetry.body.error.message).toContain("different details");
    expect(order?.items[0]).toMatchObject({
      lineTotalPaise: 2_500_000,
      productName: "Checkout Test Ring",
      sku: "CHECKOUT-RING-14",
      unitPricePaise: 2_500_000,
    });
    expect(inventory).toMatchObject({ onHand: 1, reserved: 0 });
    expect(cart?.status).toBe("converted");
    await expect(OrderModel.countDocuments({ brandId })).resolves.toBe(1);
    await expect(
      InventoryMovementModel.countDocuments({ type: "reservation" }),
    ).resolves.toBe(1);
    await expect(
      InventoryMovementModel.countDocuments({ type: "sale" }),
    ).resolves.toBe(1);
  });

  it.each([
    ["failure", "failed"],
    ["cancel", "cancelled"],
  ] as const)(
    "releases reservations for the %s payment outcome",
    async (outcome, paymentStatus) => {
      const response = await postCheckout(checkoutBody(outcome)).expect(200);
      const inventory = await InventoryItemModel.findById(inventoryItemId)
        .lean()
        .exec();

      expect(response.body.data).toMatchObject({
        orderStatus: "cancelled",
        paymentStatus,
      });
      expect(inventory).toMatchObject({ onHand: 2, reserved: 0 });
      await expect(
        InventoryMovementModel.countDocuments({
          type: "reservation_released",
        }),
      ).resolves.toBe(1);
    },
  );

  it("keeps stock reserved while a demo payment is pending", async () => {
    const body = checkoutBody("pending");
    const response = await postCheckout(body).expect(200);
    const retry = await postCheckout(body).expect(200);
    const inventory = await InventoryItemModel.findById(inventoryItemId)
      .lean()
      .exec();

    expect(response.body.data).toMatchObject({
      orderStatus: "payment_pending",
      paymentStatus: "pending",
    });
    expect(retry.body.data.orderNumber).toBe(response.body.data.orderNumber);
    expect(inventory).toMatchObject({ onHand: 2, reserved: 1 });
    await expect(
      InventoryReservationModel.countDocuments({ status: "active" }),
    ).resolves.toBe(1);
    await expect(
      InventoryMovementModel.countDocuments({ type: "reservation" }),
    ).resolves.toBe(1);
  });

  it("uses a changed server price rather than the price seen when carting", async () => {
    await ProductModel.updateOne(
      { _id: productId, "variants._id": variantId },
      { $set: { "variants.$.pricePaise": 2_750_000 } },
      { runValidators: true },
    ).exec();

    const response = await postCheckout(
      checkoutBody("success", "checkout_reprice_operation_0001"),
    ).expect(200);

    expect(response.body.data).toMatchObject({
      subtotalPaise: 2_750_000,
      totalPaise: 2_750_000,
    });
  });

  it("rejects insufficient stock before creating an order", async () => {
    await InventoryItemModel.updateOne(
      { _id: inventoryItemId },
      { $set: { onHand: 0 } },
      { runValidators: true },
    ).exec();

    const response = await postCheckout(
      checkoutBody("success", "checkout_no_stock_operation_0001"),
    ).expect(409);

    expect(response.body.error.message).toContain("currently available");
    await expect(OrderModel.countDocuments({ brandId })).resolves.toBe(0);
  });

  it("rejects discounts and browser-supplied totals", async () => {
    const discount = await postCheckout({
      ...checkoutBody("success", "checkout_discount_operation_0001"),
      discountCode: "DEMO10",
    }).expect(409);
    const total = await postCheckout({
      ...checkoutBody("success", "checkout_total_operation_0001"),
      totalPaise: 1,
    }).expect(400);

    expect(discount.body.error.code).toBe("CONFLICT");
    expect(total.body.error.code).toBe("VALIDATION_ERROR");
    await expect(OrderModel.countDocuments({ brandId })).resolves.toBe(0);
  });

  it("requires a valid cart cookie and validated guest contact data", async () => {
    const missingCart = await request(app)
      .post("/api/v1/checkout")
      .send(checkoutBody("success", "checkout_missing_cart_operation"))
      .expect(400);
    const invalidContact = await postCheckout({
      ...checkoutBody("success", "checkout_invalid_contact_operation"),
      contact: {
        email: "not-an-email",
        name: "D",
        phone: "123",
      },
    }).expect(400);

    expect(missingCart.body.error.code).toBe("BAD_REQUEST");
    expect(invalidContact.body.error.code).toBe("VALIDATION_ERROR");
    await expect(OrderModel.countDocuments({ brandId })).resolves.toBe(0);
  });

  it("keeps DemoPaymentProvider unavailable when DEMO_MODE is false", async () => {
    const disabledApp = createApp(
      { ...environment, demoMode: false },
      {
        databaseReadinessProbe: () => true,
        logger: createLogger(environment),
      },
    );
    const response = await request(disabledApp)
      .post("/api/v1/checkout")
      .set("Cookie", checkoutCookie)
      .send(checkoutBody("success", "checkout_demo_disabled_operation"))
      .expect(503);

    expect(response.body.error.message).toContain("demo payments are disabled");
    await expect(OrderModel.countDocuments({ brandId })).resolves.toBe(0);
  });
});
