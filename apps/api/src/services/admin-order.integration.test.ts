import { hash } from "bcryptjs";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { Types } from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import { connectToDatabase, disconnectFromDatabase } from "../db/connection.js";
import { createLogger } from "../lib/logger.js";
import {
  AdminAuthAuditModel, AdminOrderEventModel, AdminSessionModel, AdminUserModel, BrandModel,
  InventoryItemModel, InventoryMovementModel, InventoryReservationModel, OrderModel,
} from "../models/index.js";

const environment: ApiEnvironment = {
  corsAllowedOrigins: ["https://admin.orders.test"], demoMode: true, paymentMode: "demo", logLevel: "silent",
  mongodbUri: "mongodb://127.0.0.1:27017/orders-test", nodeEnvironment: "test",
  orderAccessTokenSecret: "test-order-access-secret-with-at-least-32-characters",
  port: 4000, rateLimitMax: 1_000, rateLimitWindowMs: 60_000,
  storefrontUrl: "https://store.example.test", trustProxyHops: 0,
};
const password = "OrderAdmin!2026";
let mongoServer: MongoMemoryReplSet | undefined;
let app: ReturnType<typeof createApp>;
let brandId: Types.ObjectId;
let inventoryItemId: Types.ObjectId;
let orderId: Types.ObjectId;

function cookieFrom(response: Readonly<{ headers: Record<string, unknown> }>): string {
  const header = response.headers["set-cookie"]; const raw = Array.isArray(header) ? header[0] : header;
  if (typeof raw !== "string") throw new Error("Expected session cookie.");
  return raw.split(";", 1)[0] ?? "";
}
async function login(email = "owner@orders.test") {
  const response = await request(app).post("/api/v1/admin/auth/login").set("Origin", "https://admin.orders.test")
    .send({ email, password }).expect(200);
  return cookieFrom(response);
}

describe.sequential("admin order API and inventory restoration", () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
    await connectToDatabase(mongoServer.getUri("jewellery-step15-orders"));
    await Promise.all([AdminAuthAuditModel.init(), AdminOrderEventModel.init(), AdminSessionModel.init(), AdminUserModel.init(),
      BrandModel.init(), InventoryItemModel.init(), InventoryMovementModel.init(), InventoryReservationModel.init(), OrderModel.init()]);
    app = createApp(environment, { databaseReadinessProbe: () => true, logger: createLogger(environment) });
  }, 600_000);

  beforeEach(async () => {
    for (const model of [AdminAuthAuditModel, AdminOrderEventModel, AdminSessionModel, AdminUserModel,
      InventoryMovementModel, InventoryReservationModel, InventoryItemModel, OrderModel, BrandModel]) {
      await model.collection.deleteMany({});
    }
    brandId = new Types.ObjectId(); inventoryItemId = new Types.ObjectId(); orderId = new Types.ObjectId();
    await BrandModel.create({ _id: brandId, brandKey: "orders-test", contact: { email: "care@orders.test", phone: "+919000000001" }, name: "Order Test Jewellery",
      theme: { accentColour: "#B8894A", backgroundColour: "#FAF7F2", bodyFontFamily: "Inter", headingFontFamily: "Georgia", primaryColour: "#241B18", secondaryColour: "#E9DED2", textColour: "#332925" } });
    const passwordHash = await hash(password, 4);
    await AdminUserModel.create([
      { brandId, email: "owner@orders.test", name: "Order Owner", passwordHash, role: "owner" },
      { brandId, email: "marketing@orders.test", name: "Order Marketer", passwordHash, role: "marketing" },
    ]);
    await InventoryItemModel.create({ _id: inventoryItemId, brandId, lowStockThreshold: 1, onHand: 1, reserved: 0, sku: "ORDER-SKU-001" });
    await OrderModel.create({ _id: orderId, brandId, customerSnapshot: { email: "customer@example.test", name: "Test Customer", phone: "+919876543210" },
      discountPaise: 0, fulfilmentStatus: "unfulfilled", items: [{ imageUrl: "https://images.example.test/ring.jpg", inventoryItemId,
        lineTotalPaise: 250000, productId: new Types.ObjectId(), productName: "Snapshot Ring", quantity: 1, sku: "ORDER-SKU-001", unitPricePaise: 250000,
        variant: { colour: "Gold", finish: "Polished", material: "Gold vermeil", title: "Gold · Standard" }, variantId: new Types.ObjectId() }],
      orderNumber: "ORD-STEP15-001", paymentProvider: "demo", paymentReference: "demo_paid_001", paymentStatus: "paid", placedAt: new Date("2026-08-10T08:00:00.000Z"),
      shippingAddressSnapshot: { city: "Mumbai", countryCode: "IN", line1: "1 Test Avenue", postalCode: "400001", recipientName: "Test Customer", state: "Maharashtra" },
      shippingPaise: 0, status: "confirmed", subtotalPaise: 250000, taxPaise: 0, totalPaise: 250000 });
  });

  afterAll(async () => { await disconnectFromDatabase(); await mongoServer?.stop(); });

  it("searches, filters, details, notes, validates transitions and exports", async () => {
    const cookie = await login();
    const list = await request(app).get("/api/v1/admin/orders?q=STEP15&orderStatus=confirmed&page=1&pageSize=20").set("Cookie", cookie).expect(200);
    expect(list.body.data.items).toHaveLength(1); expect(list.body.data.items[0].totalPaise).toBe(250000);
    await request(app).post(`/api/v1/admin/orders/${orderId.toString()}/fulfilment`).set("Cookie", cookie)
      .send({ operationId: "fulfil_skip_001", reason: "Invalid skipped state", status: "packed" }).expect(409);
    await request(app).post(`/api/v1/admin/orders/${orderId.toString()}/notes`).set("Cookie", cookie)
      .send({ note: "Gift wrap checked by fulfilment.", operationId: "internal_note_001" }).expect(200);
    const detail = await request(app).get(`/api/v1/admin/orders/${orderId.toString()}`).set("Cookie", cookie).expect(200);
    expect(detail.body.data.timeline).toEqual(expect.arrayContaining([expect.objectContaining({ eventType: "internal_note", message: "Gift wrap checked by fulfilment." })]));
    const csv = await request(app).get("/api/v1/admin/orders/export.csv?paymentStatus=paid").set("Cookie", cookie).expect(200);
    expect(csv.headers["content-type"]).toContain("text/csv"); expect(csv.text).toContain("ORD-STEP15-001");
  });

  it("cancels and refunds idempotently while restoring sold stock exactly once", async () => {
    const cookie = await login();
    const cancel = { operationId: "demo_cancel_step15_001", reason: "Customer requested cancellation." };
    expect((await request(app).post(`/api/v1/admin/orders/${orderId.toString()}/cancel`).set("Cookie", cookie).send(cancel).expect(200)).body.data.changed).toBe(true);
    expect((await request(app).post(`/api/v1/admin/orders/${orderId.toString()}/cancel`).set("Cookie", cookie).send(cancel).expect(200)).body.data.changed).toBe(false);
    const refund = { operationId: "demo_refund_step15_001", reason: "Demo refund approved." };
    expect((await request(app).post(`/api/v1/admin/orders/${orderId.toString()}/refund`).set("Cookie", cookie).send(refund).expect(200)).body.data.changed).toBe(true);
    expect((await request(app).post(`/api/v1/admin/orders/${orderId.toString()}/refund`).set("Cookie", cookie).send(refund).expect(200)).body.data.changed).toBe(false);
    expect(await InventoryItemModel.findById(inventoryItemId).lean()).toMatchObject({ onHand: 2, reserved: 0 });
    expect(await InventoryMovementModel.countDocuments({ type: "return", referenceId: orderId.toString() })).toBe(1);
    expect(await OrderModel.findById(orderId).lean()).toMatchObject({ status: "refunded", paymentStatus: "refunded" });
    expect(await AdminOrderEventModel.countDocuments({ orderId })).toBe(2);
  });

  it("rejects untrusted direct status input and forbids marketing refunds", async () => {
    const owner = await login();
    await request(app).post(`/api/v1/admin/orders/${orderId.toString()}/cancel`).set("Cookie", owner)
      .send({ operationId: "demo_cancel_bad_001", reason: "Valid reason", status: "refunded" }).expect(400);
    const marketing = await login("marketing@orders.test");
    await request(app).post(`/api/v1/admin/orders/${orderId.toString()}/refund`).set("Cookie", marketing)
      .send({ operationId: "demo_refund_forbidden_001", reason: "Not permitted" }).expect(403);
  });

  it("gates demo financial actions and keeps timeline events immutable", async () => {
    const disabledApp = createApp({ ...environment, demoMode: false }, { databaseReadinessProbe: () => true, logger: createLogger(environment) });
    const loginResponse = await request(disabledApp).post("/api/v1/admin/auth/login").set("Origin", "https://admin.orders.test")
      .send({ email: "owner@orders.test", password }).expect(200);
    await request(disabledApp).post(`/api/v1/admin/orders/${orderId.toString()}/cancel`).set("Cookie", cookieFrom(loginResponse))
      .send({ operationId: "demo_mode_disabled_001", reason: "Must remain gated" }).expect(503);

    const cookie = await login();
    await request(app).post(`/api/v1/admin/orders/${orderId.toString()}/notes`).set("Cookie", cookie)
      .send({ note: "Immutable operational note.", operationId: "immutable_note_001" }).expect(200);
    const event = await AdminOrderEventModel.findOne({ operationId: "immutable_note_001" }).exec();
    await expect(AdminOrderEventModel.updateOne({ _id: event?._id }, { $set: { message: "Changed" } })).rejects.toThrow("immutable");
  });
});
