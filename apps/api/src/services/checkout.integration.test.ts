import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { createDefaultStorefrontMerchandising } from "@jewellery/config";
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
  AnalyticsEventModel,
  BrandModel,
  CartModel,
  CouponClaimModel,
  DiscountModel,
  EmailDeliveryModel,
  InventoryItemModel,
  InventoryMovementModel,
  InventoryReservationModel,
  OrderModel,
  ProductModel,
  StorefrontConfigModel,
} from "../models/index.js";
import type {
  EmailMessage,
  EmailProvider,
} from "./email-provider.js";

const cartId = "checkout-cart-id-000000000000000000000000";
const checkoutCookie = `jewellery_cart_id=${cartId}`;
const now = new Date("2026-08-09T12:00:00.000Z");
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

let mongoServer: MongoMemoryReplSet | undefined;
let app: ReturnType<typeof createApp>;
let brandId: Types.ObjectId;
let inventoryItemId: Types.ObjectId;
let productId: Types.ObjectId;
let variantId: Types.ObjectId;

class FakeEmailProvider implements EmailProvider {
  public readonly name = "test" as const;
  public readonly messages: EmailMessage[] = [];
  public shouldFail = false;

  public async send(message: EmailMessage): Promise<{ messageId: string }> {
    this.messages.push(message);
    if (this.shouldFail) throw new Error("Fake email delivery failed.");
    return { messageId: `test-message-${this.messages.length}` };
  }
}

const fakeEmailProvider = new FakeEmailProvider();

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
    AnalyticsEventModel.init(),
    BrandModel.init(),
    CartModel.init(),
    CouponClaimModel.init(),
    DiscountModel.init(),
    EmailDeliveryModel.init(),
    InventoryItemModel.init(),
    InventoryMovementModel.init(),
    InventoryReservationModel.init(),
    OrderModel.init(),
    ProductModel.init(),
  ]);
  app = createApp(environment, {
    databaseReadinessProbe: () => true,
    emailProvider: fakeEmailProvider,
    logger: createLogger(environment),
  });
}, 600_000);

beforeEach(async () => {
  fakeEmailProvider.messages.length = 0;
  fakeEmailProvider.shouldFail = false;
  await AnalyticsEventModel.collection.deleteMany({});
  await EmailDeliveryModel.collection.deleteMany({});
  await InventoryReservationModel.collection.deleteMany({});
  await InventoryMovementModel.collection.deleteMany({});
  await OrderModel.collection.deleteMany({});
  await CartModel.collection.deleteMany({});
  await CouponClaimModel.collection.deleteMany({});
  await DiscountModel.collection.deleteMany({});
  await ProductModel.collection.deleteMany({});
  await InventoryItemModel.collection.deleteMany({});
  await BrandModel.collection.deleteMany({});
  await StorefrontConfigModel.collection.deleteMany({});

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
  it("keeps an already-paid idempotent checkout readable after ordering is paused", async () => {
    const body = checkoutBody("success", "checkout_paid_before_pause_0001");
    const first = await postCheckout(body).expect(200);
    const defaults = createDefaultStorefrontMerchandising({
      announcement: { enabled: false, text: "Test announcement" },
      contact: { email: "care@example.test", phone: "+919000000001" },
    });
    await StorefrontConfigModel.create({ brandId, ...defaults, storeMode: "orders_paused" });

    const retry = await postCheckout(body).expect(200);
    expect(retry.body.data.orderNumber).toBe(first.body.data.orderNumber);
    expect(await OrderModel.countDocuments({ brandId })).toBe(1);
  });

  it.each(["catalogue", "orders_paused"] as const)("blocks cart mutations and direct checkout in %s mode", async (mode) => {
    const defaults = createDefaultStorefrontMerchandising({
      announcement: { enabled: false, text: "Test announcement" },
      contact: { email: "care@example.test", phone: "+919000000001" },
    });
    await StorefrontConfigModel.create({ brandId, ...defaults, storeMode: mode });

    await request(app).get("/api/v1/cart").set("Cookie", checkoutCookie).expect(200);
    await request(app).post("/api/v1/cart/items").set("Cookie", checkoutCookie).send({ variantId: variantId.toString(), quantity: 1 }).expect(409);
    await request(app).patch(`/api/v1/cart/items/${variantId}`).set("Cookie", checkoutCookie).send({ quantity: 2 }).expect(409);
    const blocked = await postCheckout(checkoutBody("success")).expect(409);
    expect(blocked.body.error.code).toBe("CONFLICT");
    expect(await OrderModel.countDocuments({ brandId })).toBe(0);
    expect(await InventoryReservationModel.countDocuments({ brandId })).toBe(0);
    await request(app).delete(`/api/v1/cart/items/${variantId}`).set("Cookie", checkoutCookie).expect(200);
  });
  it("stores idempotent client events with only allowlisted properties", async () => {
    const input = {
      anonymousId: "9f1522d4-29d7-4c08-af84-8aa0a3808498",
      eventId: "8c14c6d7-f43e-4fc5-93bf-09bddf89bcc2",
      name: "Product Viewed",
      properties: {
        address: "must be stripped",
        pricePaise: 1,
        productId: productId.toString(),
        slug: "checkout-test-ring",
      },
      sessionId: "71c47b0f-f25e-40d6-a7ea-41a0dce16fab",
    };
    await request(app).post("/api/v1/analytics/events").send(input).expect(202);
    await request(app).post("/api/v1/analytics/events").send(input).expect(202);

    const events = await AnalyticsEventModel.find({ brandId }).lean().exec();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      anonymousId: input.anonymousId,
      name: "Product Viewed",
      sessionId: input.sessionId,
      source: "client",
    });
    expect(events[0]?.properties).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: "productId", stringValue: productId.toString() }),
        expect.objectContaining({ key: "slug", stringValue: "checkout-test-ring" }),
      ]),
    );
    expect(events[0]?.properties).toHaveLength(2);
  });

  it("creates one paid order and consumes stock only once across retries", async () => {
    const body = checkoutBody("success");
    const first = await postCheckout(body).expect(200);
    const second = await postCheckout(body).expect(200);
    const inventory = await InventoryItemModel.findById(inventoryItemId)
      .lean()
      .exec();
    const order = await OrderModel.findOne({ brandId }).lean().exec();
    const securedOrder = await OrderModel.findOne({ brandId })
      .select("+confirmationTokenHash")
      .lean()
      .exec();
    const delivery = await EmailDeliveryModel.findOne({ brandId })
      .select("+recipientHash")
      .lean()
      .exec();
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
    expect(first.body.data.confirmationToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second.body.data.orderNumber).toBe(first.body.data.orderNumber);
    expect(second.body.data.confirmationToken).toBe(
      first.body.data.confirmationToken,
    );
    expect(securedOrder?.confirmationTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(securedOrder?.confirmationTokenHash).not.toBe(
      first.body.data.confirmationToken,
    );
    expect(securedOrder?.confirmationExpiresAt).toBeInstanceOf(Date);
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
    const purchaseEvent = await AnalyticsEventModel.findOne({
      brandId,
      name: "Order Completed",
    })
      .lean()
      .exec();
    expect(purchaseEvent).toMatchObject({ source: "server" });
    expect(purchaseEvent?.properties).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: "subtotalPaise", numberValue: 2_500_000 }),
        expect.objectContaining({ key: "discountPaise", numberValue: 0 }),
        expect.objectContaining({ key: "totalPaise", numberValue: 2_500_000 }),
      ]),
    );
    await expect(
      AnalyticsEventModel.countDocuments({ brandId, name: "Order Completed" }),
    ).resolves.toBe(1);
    await expect(
      InventoryMovementModel.countDocuments({ type: "reservation" }),
    ).resolves.toBe(1);
    await expect(
      InventoryMovementModel.countDocuments({ type: "sale" }),
    ).resolves.toBe(1);
    await expect(EmailDeliveryModel.countDocuments({ status: "sent" })).resolves.toBe(1);
    expect(delivery?.recipientHash).toMatch(/^[a-f0-9]{64}$/);
    expect(delivery?.recipientHash).not.toBe("demo.customer@example.test");
    expect(fakeEmailProvider.messages).toHaveLength(1);
    expect(fakeEmailProvider.messages[0]).toMatchObject({
      idempotencyKey: `order_confirmation/${order?._id.toString()}`,
      to: "demo.customer@example.test",
    });
    expect(fakeEmailProvider.messages[0]?.subject).toContain(
      "Checkout Test Jewellery",
    );
    expect(fakeEmailProvider.messages[0]?.html).not.toContain("+919876543210");
    expect(fakeEmailProvider.messages[0]?.html).not.toContain(
      "14 Fictional Demo Avenue",
    );
  });

  it("opens confirmation securely and tracks only with matching contact details", async () => {
    const checkout = await postCheckout(
      checkoutBody("success", "checkout_order_access_operation_0001"),
    ).expect(200);
    const confirmationToken = checkout.body.data.confirmationToken as string;
    const orderNumber = checkout.body.data.orderNumber as string;

    const confirmation = await request(app)
      .post("/api/v1/orders/confirmation")
      .send({ token: confirmationToken })
      .expect(200);
    const tracking = await request(app)
      .post("/api/v1/orders/track")
      .send({ email: "DEMO.CUSTOMER@EXAMPLE.TEST", orderNumber })
      .expect(200);
    const rejected = await request(app)
      .post("/api/v1/orders/track")
      .send({ email: "someone.else@example.test", orderNumber })
      .expect(404);

    expect(confirmation.body.data).toMatchObject({
      orderNumber,
      orderStatus: "confirmed",
      paymentStatus: "paid",
    });
    expect(confirmation.body.data).not.toHaveProperty("customerSnapshot");
    expect(confirmation.body.data).not.toHaveProperty("shippingAddressSnapshot");
    expect(tracking.body.data.timeline.payment).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: "Payment confirmed", state: "completed" }),
      ]),
    );
    expect(rejected.body.error.message).toBe(
      "Order details could not be verified.",
    );
  });

  it("rejects an expired confirmation token with the generic access response", async () => {
    const checkout = await postCheckout(
      checkoutBody("success", "checkout_expired_access_operation_0001"),
    ).expect(200);
    await OrderModel.updateOne(
      { orderNumber: checkout.body.data.orderNumber },
      { $set: { confirmationExpiresAt: new Date("2000-01-01T00:00:00.000Z") } },
    ).exec();

    const response = await request(app)
      .post("/api/v1/orders/confirmation")
      .send({ token: checkout.body.data.confirmationToken })
      .expect(404);

    expect(response.body.error.message).toBe(
      "Order details could not be verified.",
    );
  });

  it("keeps checkout successful and records a failed optional email delivery", async () => {
    fakeEmailProvider.shouldFail = true;
    const body = checkoutBody(
      "success",
      "checkout_optional_email_failure_operation_0001",
    );
    const first = await postCheckout(body).expect(200);
    const retry = await postCheckout(body).expect(200);
    const delivery = await EmailDeliveryModel.findOne({ brandId }).lean().exec();

    expect(first.body.data).toMatchObject({
      orderStatus: "confirmed",
      paymentStatus: "paid",
    });
    expect(first.body.data.confirmationToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(retry.body.data.confirmationToken).toBe(
      first.body.data.confirmationToken,
    );
    expect(delivery).toMatchObject({
      attemptCount: 1,
      errorCode: "Error",
      status: "failed",
    });
    expect(fakeEmailProvider.messages).toHaveLength(1);
  });

  it.each([
    ["failure", "failed"],
    ["cancel", "cancelled"],
  ] as const)(
    "releases reservations for the %s payment outcome",
    async (outcome, paymentStatus) => {
      const response = await postCheckout(checkoutBody(outcome)).expect(200);
      await postCheckout(checkoutBody(outcome)).expect(200);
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
      expect(fakeEmailProvider.messages).toHaveLength(1);
      expect(fakeEmailProvider.messages[0]?.subject).toContain(
        "payment not completed",
      );
      await expect(EmailDeliveryModel.countDocuments({ status: "sent" })).resolves.toBe(1);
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

  it("applies server-priced coupons and rejects browser-supplied totals", async () => {
    await DiscountModel.create({
      active: true,
      brandId,
      claimedCount: 0,
      code: "DEMO10",
      description: "Ten percent off the checkout test product.",
      discountType: "percentage",
      maximumDiscountPaise: 300_000,
      minimumOrderPaise: 1_000_000,
      name: "Demo ten percent",
      percentageBps: 1_000,
      redeemedCount: 0,
      restrictions: { categories: ["rings"], collectionIds: [], productIds: [] },
      usageLimit: 5,
    });
    const discount = await postCheckout({
      ...checkoutBody("success", "checkout_discount_operation_0001"),
      discountCode: "DEMO10",
    }).expect(200);
    const total = await postCheckout({
      ...checkoutBody("success", "checkout_total_operation_0001"),
      totalPaise: 1,
    }).expect(400);

    expect(discount.body.data).toMatchObject({
      discountPaise: 250_000,
      subtotalPaise: 2_500_000,
      totalPaise: 2_250_000,
    });
    expect(total.body.error.code).toBe("VALIDATION_ERROR");
    await expect(OrderModel.countDocuments({ brandId })).resolves.toBe(1);
    await expect(
      CouponClaimModel.countDocuments({ brandId, status: "committed" }),
    ).resolves.toBe(1);
    const storedDiscount = await DiscountModel.findOne({ brandId }).lean().exec();
    expect(storedDiscount).toMatchObject({ claimedCount: 1, redeemedCount: 1 });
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
