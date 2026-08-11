import type { DemoScenario, DemoSimulationCounts } from "@jewellery/contracts";
import mongoose, { Types } from "mongoose";

import type { DemoCatalogueVariant, DemoSimulationPlan } from "../lib/demo-simulation-plan.js";
import {
  AnalyticsEventModel,
  CartModel,
  CustomerModel,
  DemoSimulationRunModel,
  InventoryItemModel,
  OrderModel,
  ProductModel,
} from "../models/index.js";
import { analyticsPropertyDocuments } from "./analytics-repository.js";

export type DemoInventoryCandidate = Readonly<{ available: number; inventoryItemId: string; lowStockThreshold: number }>;
export type DemoRunRecord = Readonly<{
  _id: Types.ObjectId;
  counts: DemoSimulationCounts;
  from: Date;
  inventoryAdjustments: readonly Readonly<{ delta: number; inventoryItemId: Types.ObjectId }>[];
  reportIds: readonly Types.ObjectId[];
  scenario: DemoScenario;
  seed: string;
  semanticChecksum: string;
  to: Date;
}>;
export type DemoDeleteResult = Readonly<{ analyticsEventsDeleted: number; cartsDeleted: number; customersDeleted: number; ordersDeleted: number }>;

export interface DemoSimulationRepositoryPort {
  addInventoryAdjustment(runId: string, inventoryItemId: string, delta: number): Promise<void>;
  createRun(input: Readonly<{ actorAdminUserId: string; brandId: string; from: string; plan: DemoSimulationPlan; scenario: DemoScenario; seed: string; to: string }>): Promise<DemoRunRecord>;
  deleteTaggedData(brandId: string, runIds: readonly string[]): Promise<DemoDeleteResult>;
  findActiveRuns(brandId: string): Promise<readonly DemoRunRecord[]>;
  findLatestActive(brandId: string): Promise<DemoRunRecord | null>;
  insertPlan(brandId: string, runId: string, plan: DemoSimulationPlan, expiresAt: Date): Promise<void>;
  listCatalogue(brandId: string): Promise<readonly DemoCatalogueVariant[]>;
  listInventoryRiskCandidates(brandId: string, limit: number): Promise<readonly DemoInventoryCandidate[]>;
  markReset(brandId: string, runIds: readonly string[], resetAt: Date): Promise<void>;
  setReportIds(runId: string, reportIds: readonly string[]): Promise<void>;
}

type ProductLean = Readonly<{ _id: Types.ObjectId; media: readonly Readonly<{ sortOrder: number; url: string }>[]; name: string; slug: string; variants: readonly Readonly<{ _id: Types.ObjectId; colour: string; finish: string; inventoryItemId: Types.ObjectId; isActive: boolean; material: string; pricePaise: number; size?: string | null; sku: string; title: string }>[] }>;

function toRun(record: DemoRunRecord | null): DemoRunRecord | null { return record; }

export class DemoSimulationRepository implements DemoSimulationRepositoryPort {
  public async listCatalogue(brandId: string): Promise<readonly DemoCatalogueVariant[]> {
    const products = await ProductModel.find({ brandId: new Types.ObjectId(brandId), deletedAt: null, status: "published" }).select("media name slug variants").sort({ _id: 1 }).lean<ProductLean[]>().exec();
    return products.flatMap((product) => product.variants.filter((variant) => variant.isActive).map((variant) => ({
      colour: variant.colour,
      finish: variant.finish,
      imageUrl: [...product.media].sort((left, right) => left.sortOrder - right.sortOrder)[0]?.url ?? null,
      inventoryItemId: variant.inventoryItemId.toString(),
      material: variant.material,
      pricePaise: variant.pricePaise,
      productId: product._id.toString(),
      productName: product.name,
      productSlug: product.slug,
      size: variant.size ?? null,
      sku: variant.sku,
      title: variant.title,
      variantId: variant._id.toString(),
    })));
  }

  public async createRun(input: Readonly<{ actorAdminUserId: string; brandId: string; from: string; plan: DemoSimulationPlan; scenario: DemoScenario; seed: string; to: string }>): Promise<DemoRunRecord> {
    const record = await DemoSimulationRunModel.create({
      actorAdminUserId: new Types.ObjectId(input.actorAdminUserId),
      brandId: new Types.ObjectId(input.brandId),
      counts: input.plan.counts,
      from: new Date(`${input.from}T00:00:00.000Z`),
      scenario: input.scenario,
      seed: input.seed,
      semanticChecksum: input.plan.checksum,
      to: new Date(`${input.to}T00:00:00.000Z`),
    });
    return record.toObject<DemoRunRecord>();
  }

  public async insertPlan(brandId: string, runId: string, plan: DemoSimulationPlan, expiresAt: Date): Promise<void> {
    const brandObjectId = new Types.ObjectId(brandId);
    const runObjectId = new Types.ObjectId(runId);
    if (plan.customers.length > 0) await CustomerModel.insertMany(plan.customers.map((customer) => ({
      _id: new Types.ObjectId(customer.id), brandId: brandObjectId, demoSimulationId: runObjectId, email: customer.email,
      firstOrderAt: customer.firstOrderAt, lastOrderAt: customer.lastOrderAt, lifetimeValuePaise: customer.lifetimeValuePaise,
      marketingConsent: false, name: customer.name, orderCount: customer.orderCount, phone: customer.phone,
    })));
    if (plan.carts.length > 0) await CartModel.insertMany(plan.carts.map((cart) => ({
      _id: new Types.ObjectId(cart.id), brandId: brandObjectId, cartId: cart.cartId, currency: "INR", demoSimulationId: runObjectId,
      expiresAt, items: cart.items.map((item) => ({ productId: new Types.ObjectId(item.productId), quantity: item.quantity, variantId: new Types.ObjectId(item.variantId) })), status: cart.status,
    })));
    if (plan.orders.length > 0) await OrderModel.insertMany(plan.orders.map((order) => ({
      _id: new Types.ObjectId(order.id), brandId: brandObjectId, currency: "INR", customerId: new Types.ObjectId(order.customerId),
      cancelledAt: order.status === "cancelled" ? order.occurredAt : null, createdAt: order.occurredAt,
      customerSnapshot: { email: order.email, name: `Demo Customer`, phone: "9000000000" }, demoSimulationId: runObjectId,
      discountPaise: 0, fulfilmentStatus: order.status === "refunded" ? "returned" : "unfulfilled",
      items: [{ imageUrl: order.item.imageUrl, inventoryItemId: new Types.ObjectId(order.item.inventoryItemId), lineTotalPaise: order.item.pricePaise, productId: new Types.ObjectId(order.item.productId), productName: order.item.productName, quantity: 1, sku: order.item.sku, unitPricePaise: order.item.pricePaise, variant: { colour: order.item.colour, finish: order.item.finish, material: order.item.material, size: order.item.size, title: order.item.title }, variantId: new Types.ObjectId(order.item.variantId) }],
      orderNumber: order.orderNumber, paymentProvider: "demo", paymentReference: `demo-simulator-${order.id}`,
      paymentStatus: order.paymentStatus, placedAt: order.status === "cancelled" ? null : order.occurredAt, refundedAt: order.status === "refunded" ? order.occurredAt : null,
      shippingAddressSnapshot: { city: "Mumbai", countryCode: "IN", line1: "Demo simulation address", line2: null, postalCode: "400001", recipientName: "Demo Customer", state: "Maharashtra" },
      shippingPaise: 0, status: order.status, subtotalPaise: order.totalPaise, taxPaise: 0, totalPaise: order.totalPaise, updatedAt: order.occurredAt,
    })));
    if (plan.events.length > 0) await AnalyticsEventModel.insertMany(plan.events.map((event, index) => ({
      anonymousId: event.anonymousId, brandId: brandObjectId, demoSimulationId: runObjectId, eventId: `demo-${runId}-${index}`,
      name: event.name, occurredAt: event.occurredAt, properties: analyticsPropertyDocuments(event.properties), sessionId: event.sessionId,
      source: event.source, sourceKey: event.sourceKey,
    })));
  }

  public async listInventoryRiskCandidates(brandId: string, limit: number): Promise<readonly DemoInventoryCandidate[]> {
    const records = await InventoryItemModel.find({ brandId: new Types.ObjectId(brandId), deletedAt: null, $expr: mongoose.trusted({ $gt: [{ $subtract: ["$onHand", "$reserved"] }, 0] }) })
      .select("lowStockThreshold onHand reserved").sort({ onHand: -1, _id: 1 }).limit(limit).lean<readonly { _id: Types.ObjectId; lowStockThreshold: number; onHand: number; reserved: number }[]>().exec();
    return records.map((record) => ({ available: record.onHand - record.reserved, inventoryItemId: record._id.toString(), lowStockThreshold: record.lowStockThreshold }));
  }

  public async addInventoryAdjustment(runId: string, inventoryItemId: string, delta: number): Promise<void> {
    await DemoSimulationRunModel.updateOne({ _id: new Types.ObjectId(runId), status: "active" }, { $push: { inventoryAdjustments: { delta, inventoryItemId: new Types.ObjectId(inventoryItemId) } } }, { runValidators: true }).exec();
  }

  public async setReportIds(runId: string, reportIds: readonly string[]): Promise<void> {
    await DemoSimulationRunModel.updateOne({ _id: new Types.ObjectId(runId), status: "active" }, { $set: { reportIds: reportIds.map((id) => new Types.ObjectId(id)) } }, { runValidators: true }).exec();
  }

  public async findLatestActive(brandId: string): Promise<DemoRunRecord | null> {
    return toRun(await DemoSimulationRunModel.findOne({ brandId: new Types.ObjectId(brandId), status: "active" }).sort({ createdAt: -1 }).lean<DemoRunRecord>().exec());
  }

  public async findActiveRuns(brandId: string): Promise<readonly DemoRunRecord[]> {
    return DemoSimulationRunModel.find({ brandId: new Types.ObjectId(brandId), status: "active" }).sort({ createdAt: 1 }).lean<DemoRunRecord[]>().exec();
  }

  public async deleteTaggedData(brandId: string, runIds: readonly string[]): Promise<DemoDeleteResult> {
    const brandObjectId = new Types.ObjectId(brandId);
    const demoSimulationId = mongoose.trusted({ $in: runIds.map((id) => new Types.ObjectId(id)) });
    const [events, carts, customers, orders] = await Promise.all([
      AnalyticsEventModel.deleteMany({ brandId: brandObjectId, demoSimulationId }).exec(),
      CartModel.deleteMany({ brandId: brandObjectId, demoSimulationId }).exec(),
      CustomerModel.deleteMany({ brandId: brandObjectId, demoSimulationId }).exec(),
      OrderModel.deleteMany({ brandId: brandObjectId, demoSimulationId }).exec(),
    ]);
    return { analyticsEventsDeleted: events.deletedCount, cartsDeleted: carts.deletedCount, customersDeleted: customers.deletedCount, ordersDeleted: orders.deletedCount };
  }

  public async markReset(brandId: string, runIds: readonly string[], resetAt: Date): Promise<void> {
    await DemoSimulationRunModel.updateMany({ _id: mongoose.trusted({ $in: runIds.map((id) => new Types.ObjectId(id)) }), brandId: new Types.ObjectId(brandId), status: "active" }, { $set: { resetAt, status: "reset" } }, { runValidators: true }).exec();
  }
}
