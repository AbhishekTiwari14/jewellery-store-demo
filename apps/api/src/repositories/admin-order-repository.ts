import type {
  AdminOrderEventType,
  AdminOrderExportQuery,
  AdminOrderListQuery,
  FulfilmentStatus,
  OrderStatus,
  PaymentStatus,
} from "@jewellery/contracts";
import mongoose, { type ClientSession, Types } from "mongoose";

import { AdminOrderEventModel, OrderModel } from "../models/index.js";

export type AdminOrderActor = Readonly<{ adminUserId: string; email: string; name: string }>;
export type AdminOrderItemRecord = Readonly<{
  imageUrl?: string | null;
  inventoryItemId: Types.ObjectId;
  lineTotalPaise: number;
  productName: string;
  quantity: number;
  sku: string;
  unitPricePaise: number;
  variant: Readonly<{ title: string }>;
}>;
export type AdminOrderRecord = Readonly<{
  _id: Types.ObjectId;
  cancelledAt?: Date | null;
  createdAt: Date;
  currency: "INR";
  customerSnapshot: Readonly<{ email: string; name: string; phone: string }>;
  discountCode?: string | null;
  discountPaise: number;
  fulfilmentStatus: FulfilmentStatus;
  items: readonly AdminOrderItemRecord[];
  orderNumber: string;
  paymentProvider?: string | null;
  paymentReference?: string | null;
  paymentStatus: PaymentStatus;
  placedAt?: Date | null;
  refundedAt?: Date | null;
  shippingAddressSnapshot: Readonly<{
    city: string; countryCode: string; line1: string; line2?: string | null;
    postalCode: string; recipientName: string; state: string;
  }>;
  shippingPaise: number;
  status: OrderStatus;
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
}>;
export type AdminOrderEventRecord = Readonly<{
  _id: Types.ObjectId;
  actorEmail: string;
  actorName: string;
  eventType: AdminOrderEventType;
  fromStatus?: string | null;
  message: string;
  occurredAt: Date;
  operationId: string;
  toStatus?: string | null;
}>;

type EventInput = Readonly<{
  actor: AdminOrderActor;
  brandId: string;
  eventType: AdminOrderEventType;
  fromStatus?: string;
  message: string;
  occurredAt: Date;
  operationId: string;
  orderId: string;
  toStatus?: string;
}>;

export interface AdminOrderRepositoryPort {
  appendEvent(input: EventInput): Promise<boolean>;
  findEvent(brandId: string, orderId: string, operationId: string): Promise<AdminOrderEventRecord | null>;
  findOrder(brandId: string, orderId: string): Promise<AdminOrderRecord | null>;
  listEvents(brandId: string, orderId: string): Promise<readonly AdminOrderEventRecord[]>;
  listOrders(brandId: string, query: AdminOrderListQuery): Promise<Readonly<{ items: readonly AdminOrderRecord[]; totalItems: number }>>;
  listOrdersForExport(brandId: string, query: AdminOrderExportQuery, limit: number): Promise<readonly AdminOrderRecord[]>;
  transitionFulfilment(input: EventInput & Readonly<{ from: FulfilmentStatus; to: FulfilmentStatus }>): Promise<boolean>;
  transitionOrder(input: EventInput & Readonly<{ from: OrderStatus; paymentStatus?: PaymentStatus; to: OrderStatus }>): Promise<boolean>;
}

function escapedRegex(value: string): RegExp {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

function filterFor(brandId: string, query: AdminOrderExportQuery | AdminOrderListQuery) {
  return {
    brandId: new Types.ObjectId(brandId),
    ...(query.fulfilmentStatus === undefined ? {} : { fulfilmentStatus: query.fulfilmentStatus }),
    ...(query.orderStatus === undefined ? {} : { status: query.orderStatus }),
    ...(query.paymentStatus === undefined ? {} : { paymentStatus: query.paymentStatus }),
    ...(query.q === undefined ? {} : { $or: [
      { orderNumber: escapedRegex(query.q) },
      { "customerSnapshot.email": escapedRegex(query.q) },
      { "customerSnapshot.name": escapedRegex(query.q) },
      { "customerSnapshot.phone": escapedRegex(query.q) },
    ] }),
  };
}

function eventDocument(input: EventInput) {
  return {
    actorAdminUserId: new Types.ObjectId(input.actor.adminUserId),
    actorEmail: input.actor.email,
    actorName: input.actor.name,
    brandId: new Types.ObjectId(input.brandId),
    eventType: input.eventType,
    ...(input.fromStatus === undefined ? {} : { fromStatus: input.fromStatus }),
    message: input.message,
    occurredAt: input.occurredAt,
    operationId: input.operationId,
    orderId: new Types.ObjectId(input.orderId),
    ...(input.toStatus === undefined ? {} : { toStatus: input.toStatus }),
  };
}

export class AdminOrderRepository implements AdminOrderRepositoryPort {
  public async listOrders(brandId: string, query: AdminOrderListQuery) {
    const filter = filterFor(brandId, query);
    const [items, totalItems] = await Promise.all([
      OrderModel.find(filter).sort({ createdAt: -1, _id: -1 })
        .skip((query.page - 1) * query.pageSize).limit(query.pageSize)
        .lean<AdminOrderRecord[]>().exec(),
      OrderModel.countDocuments(filter),
    ]);
    return { items, totalItems };
  }

  public async listOrdersForExport(brandId: string, query: AdminOrderExportQuery, limit: number) {
    return OrderModel.find(filterFor(brandId, query)).sort({ createdAt: -1, _id: -1 })
      .limit(limit).lean<AdminOrderRecord[]>().exec();
  }

  public async findOrder(brandId: string, orderId: string) {
    return OrderModel.findOne({ _id: new Types.ObjectId(orderId), brandId: new Types.ObjectId(brandId) })
      .lean<AdminOrderRecord>().exec();
  }

  public async listEvents(brandId: string, orderId: string) {
    return AdminOrderEventModel.find({ brandId: new Types.ObjectId(brandId), orderId: new Types.ObjectId(orderId) })
      .sort({ occurredAt: 1, _id: 1 }).lean<AdminOrderEventRecord[]>().exec();
  }

  public async findEvent(brandId: string, orderId: string, operationId: string) {
    return AdminOrderEventModel.findOne({
      brandId: new Types.ObjectId(brandId), operationId, orderId: new Types.ObjectId(orderId),
    }).lean<AdminOrderEventRecord>().exec();
  }

  public async appendEvent(input: EventInput): Promise<boolean> {
    try {
      await AdminOrderEventModel.create(eventDocument(input));
      return true;
    } catch (error: unknown) {
      if (this.isDuplicateKey(error)) return false;
      throw error;
    }
  }

  public async transitionOrder(input: EventInput & Readonly<{ from: OrderStatus; paymentStatus?: PaymentStatus; to: OrderStatus }>) {
    return this.withTransaction(async (session) => {
      const updated = await OrderModel.updateOne(
        { _id: new Types.ObjectId(input.orderId), brandId: new Types.ObjectId(input.brandId), status: input.from },
        { $set: {
          status: input.to,
          ...(input.paymentStatus === undefined ? {} : { paymentStatus: input.paymentStatus }),
          ...(input.to === "cancelled" ? { cancelledAt: input.occurredAt } : {}),
          ...(input.to === "refunded" ? { refundedAt: input.occurredAt } : {}),
        } },
        { runValidators: true, session },
      ).exec();
      if (updated.modifiedCount !== 1) return false;
      await AdminOrderEventModel.create([eventDocument(input)], { session });
      return true;
    });
  }

  public async transitionFulfilment(input: EventInput & Readonly<{ from: FulfilmentStatus; to: FulfilmentStatus }>) {
    return this.withTransaction(async (session) => {
      const updated = await OrderModel.updateOne(
        { _id: new Types.ObjectId(input.orderId), brandId: new Types.ObjectId(input.brandId), fulfilmentStatus: input.from },
        { $set: { fulfilmentStatus: input.to } },
        { runValidators: true, session },
      ).exec();
      if (updated.modifiedCount !== 1) return false;
      await AdminOrderEventModel.create([eventDocument(input)], { session });
      return true;
    });
  }

  private isDuplicateKey(error: unknown): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === 11_000;
  }

  private async withTransaction<T>(operation: (session: ClientSession) => Promise<T>): Promise<T> {
    const session = await mongoose.startSession();
    let result: T | undefined;
    try {
      await session.withTransaction(async () => { result = await operation(session); });
    } finally {
      await session.endSession();
    }
    if (result === undefined) throw new Error("Order transaction completed without a result.");
    return result;
  }
}
