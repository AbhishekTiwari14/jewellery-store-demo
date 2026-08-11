import mongoose, { type HydratedDocument, type Types } from "mongoose";
import { Types as MongooseTypes } from "mongoose";

import { OrderModel, type Order } from "../models/index.js";

export type OrderSnapshotItem = Readonly<{
  imageUrl?: string;
  inventoryItemId: Types.ObjectId;
  lineTotalPaise: number;
  productId: Types.ObjectId;
  productName: string;
  quantity: number;
  sku: string;
  unitPricePaise: number;
  variant: Readonly<{
    colour: string;
    finish: string;
    material: string;
    size?: string;
    title: string;
  }>;
  variantId: Types.ObjectId;
}>;

export type OrderCreateInput = Readonly<{
  anonymousCartId?: string;
  brandId: Types.ObjectId;
  checkoutFingerprint?: string;
  checkoutIdempotencyKey?: string;
  currency?: "INR";
  customerSnapshot: Readonly<{ email: string; name: string; phone: string }>;
  discountCode?: string;
  discountPaise: number;
  fulfilmentStatus?:
    | "delivered"
    | "packed"
    | "processing"
    | "returned"
    | "shipped"
    | "unfulfilled";
  items: readonly OrderSnapshotItem[];
  orderNumber: string;
  paymentReference?: string;
  paymentProvider?: string;
  paymentStatus?:
    | "authorized"
    | "cancelled"
    | "failed"
    | "paid"
    | "partially_refunded"
    | "pending"
    | "refunded";
  reservationExpiresAt?: Date;
  shippingAddressSnapshot: Readonly<{
    city: string;
    countryCode?: "IN";
    line1: string;
    line2?: string;
    postalCode: string;
    recipientName: string;
    state: string;
  }>;
  shippingPaise: number;
  status?:
    | "cancelled"
    | "confirmed"
    | "draft"
    | "payment_pending"
    | "refunded"
    | "return_requested"
    | "returned";
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
}>;

export type CheckoutOrderRecord = Readonly<{
  _id: string;
  anonymousCartId?: string;
  brandId: string;
  cancelledAt?: Date;
  checkoutFingerprint: string;
  checkoutIdempotencyKey: string;
  createdAt: Date;
  currency: "INR";
  customerSnapshot: Readonly<{ email: string; name: string; phone: string }>;
  discountPaise: number;
  fulfilmentStatus:
    | "delivered"
    | "packed"
    | "processing"
    | "returned"
    | "shipped"
    | "unfulfilled";
  items: readonly OrderSnapshotItem[];
  orderNumber: string;
  paymentReference?: string;
  paymentProvider?: string;
  paymentProviderOrderId?: string;
  paymentStatus:
    | "authorized"
    | "cancelled"
    | "failed"
    | "paid"
    | "partially_refunded"
    | "pending"
    | "refunded";
  placedAt?: Date;
  reservationExpiresAt: Date;
  shippingPaise: number;
  status:
    | "cancelled"
    | "confirmed"
    | "draft"
    | "payment_pending"
    | "refunded"
    | "return_requested"
    | "returned";
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
}>;

export type CheckoutPaymentResult = Readonly<{
  paymentReference: string;
  paymentStatus: "cancelled" | "failed" | "paid" | "pending";
  providerOrderId?: string;
}>;

export interface OrderRepositoryPort {
  createPendingCheckoutOrder(input: OrderCreateInput): Promise<CheckoutOrderRecord>;
  findCheckoutOrder(
    brandId: string,
    checkoutIdempotencyKey: string,
  ): Promise<CheckoutOrderRecord | null>;
  findOrderByConfirmationTokenHash(
    tokenHash: string,
    now: Date,
  ): Promise<CheckoutOrderRecord | null>;
  findOrderByNumber(
    brandId: string,
    orderNumber: string,
  ): Promise<CheckoutOrderRecord | null>;
  findOrderByProviderOrderId(brandId: string, providerOrderId: string): Promise<CheckoutOrderRecord | null>;
  ensureConfirmationAccess(input: Readonly<{
    brandId: string;
    expiresAt: Date;
    orderId: string;
    tokenHash: string;
  }>): Promise<Date>;
  recordCheckoutPayment(input: Readonly<{
    brandId: string;
    checkoutIdempotencyKey: string;
    now: Date;
    payment: CheckoutPaymentResult;
  }>): Promise<CheckoutOrderRecord>;
}

type CheckoutOrderLeanRecord = Omit<
  CheckoutOrderRecord,
  | "_id"
  | "anonymousCartId"
  | "brandId"
  | "cancelledAt"
  | "items"
  | "paymentReference"
  | "paymentProvider"
  | "paymentProviderOrderId"
  | "placedAt"
> &
  Readonly<{
    _id: Types.ObjectId;
    anonymousCartId?: string | null;
    brandId: Types.ObjectId;
    cancelledAt?: Date | null;
    paymentReference?: string | null;
    paymentProvider?: string | null;
    paymentProviderOrderId?: string | null;
    placedAt?: Date | null;
    items: Array<
      Omit<OrderSnapshotItem, "imageUrl" | "variant"> &
        Readonly<{
          imageUrl?: string | null;
          variant: Omit<OrderSnapshotItem["variant"], "size"> &
            Readonly<{ size?: string | null }>;
        }>
    >;
  }>;

function mapCheckoutOrder(order: CheckoutOrderLeanRecord): CheckoutOrderRecord {
  return {
    _id: order._id.toString(),
    ...(order.anonymousCartId === null || order.anonymousCartId === undefined ? {} : { anonymousCartId: order.anonymousCartId }),
    brandId: order.brandId.toString(),
    ...(order.cancelledAt === null || order.cancelledAt === undefined
      ? {}
      : { cancelledAt: order.cancelledAt }),
    checkoutFingerprint: order.checkoutFingerprint,
    checkoutIdempotencyKey: order.checkoutIdempotencyKey,
    createdAt: order.createdAt,
    currency: order.currency,
    customerSnapshot: {
      email: order.customerSnapshot.email,
      name: order.customerSnapshot.name,
      phone: order.customerSnapshot.phone,
    },
    discountPaise: order.discountPaise,
    fulfilmentStatus: order.fulfilmentStatus,
    items: order.items.map((item) => ({
      inventoryItemId: item.inventoryItemId,
      lineTotalPaise: item.lineTotalPaise,
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      sku: item.sku,
      unitPricePaise: item.unitPricePaise,
      variant: {
        colour: item.variant.colour,
        finish: item.variant.finish,
        material: item.variant.material,
        title: item.variant.title,
        ...(item.variant.size === null || item.variant.size === undefined
          ? {}
          : { size: item.variant.size }),
      },
      variantId: item.variantId,
      ...(item.imageUrl === null || item.imageUrl === undefined
        ? {}
        : { imageUrl: item.imageUrl }),
    })),
    orderNumber: order.orderNumber,
    ...(order.paymentReference === null || order.paymentReference === undefined
      ? {}
      : { paymentReference: order.paymentReference }),
    ...(order.paymentProvider === null || order.paymentProvider === undefined ? {} : { paymentProvider: order.paymentProvider }),
    ...(order.paymentProviderOrderId === null || order.paymentProviderOrderId === undefined ? {} : { paymentProviderOrderId: order.paymentProviderOrderId }),
    paymentStatus: order.paymentStatus,
    ...(order.placedAt === null || order.placedAt === undefined
      ? {}
      : { placedAt: order.placedAt }),
    reservationExpiresAt: order.reservationExpiresAt,
    shippingPaise: order.shippingPaise,
    status: order.status,
    subtotalPaise: order.subtotalPaise,
    taxPaise: order.taxPaise,
    totalPaise: order.totalPaise,
  };
}

export class OrderRepository implements OrderRepositoryPort {
  public async createOrder(
    input: OrderCreateInput,
  ): Promise<HydratedDocument<Order>> {
    return OrderModel.create(input);
  }

  public async createPendingCheckoutOrder(
    input: OrderCreateInput,
  ): Promise<CheckoutOrderRecord> {
    const order = await this.createOrder(input);
    return mapCheckoutOrder(
      order.toObject<CheckoutOrderLeanRecord>({ useProjection: false }),
    );
  }

  public async findCheckoutOrder(
    brandId: string,
    checkoutIdempotencyKey: string,
  ): Promise<CheckoutOrderRecord | null> {
    const order = await OrderModel.findOne({
      brandId: new MongooseTypes.ObjectId(brandId),
      checkoutIdempotencyKey,
    })
      .select("+checkoutFingerprint +checkoutIdempotencyKey")
      .select("+anonymousCartId")
      .lean<CheckoutOrderLeanRecord>()
      .exec();

    return order === null ? null : mapCheckoutOrder(order);
  }

  public async findOrderByConfirmationTokenHash(
    tokenHash: string,
    now: Date,
  ): Promise<CheckoutOrderRecord | null> {
    const order = await OrderModel.findOne({
      confirmationExpiresAt: mongoose.trusted({ $gt: now }),
      confirmationTokenHash: tokenHash,
      paymentStatus: "paid",
      status: "confirmed",
    })
      .select("+checkoutFingerprint +checkoutIdempotencyKey")
      .select("+anonymousCartId")
      .lean<CheckoutOrderLeanRecord>()
      .exec();

    return order === null ? null : mapCheckoutOrder(order);
  }

  public async findOrderByNumber(
    brandId: string,
    orderNumber: string,
  ): Promise<CheckoutOrderRecord | null> {
    const order = await OrderModel.findOne({
      brandId: new MongooseTypes.ObjectId(brandId),
      orderNumber,
    })
      .select("+checkoutFingerprint +checkoutIdempotencyKey")
      .select("+anonymousCartId")
      .lean<CheckoutOrderLeanRecord>()
      .exec();

    return order === null ? null : mapCheckoutOrder(order);
  }

  public async findOrderByProviderOrderId(brandId: string, providerOrderId: string): Promise<CheckoutOrderRecord | null> {
    const order = await OrderModel.findOne({ brandId: new MongooseTypes.ObjectId(brandId), paymentProvider: "razorpay_test", paymentProviderOrderId: providerOrderId })
      .select("+anonymousCartId +checkoutFingerprint +checkoutIdempotencyKey")
      .lean<CheckoutOrderLeanRecord>()
      .exec();
    return order === null ? null : mapCheckoutOrder(order);
  }

  public async ensureConfirmationAccess(
    input: Readonly<{
      brandId: string;
      expiresAt: Date;
      orderId: string;
      tokenHash: string;
    }>,
  ): Promise<Date> {
    await OrderModel.updateOne(
      {
        _id: new MongooseTypes.ObjectId(input.orderId),
        brandId: new MongooseTypes.ObjectId(input.brandId),
        confirmationTokenHash: null,
        paymentStatus: "paid",
        status: "confirmed",
      },
      {
        $set: {
          confirmationExpiresAt: input.expiresAt,
          confirmationTokenHash: input.tokenHash,
        },
      },
      { runValidators: true },
    ).exec();

    const access = await OrderModel.findOne({
      _id: new MongooseTypes.ObjectId(input.orderId),
      brandId: new MongooseTypes.ObjectId(input.brandId),
      paymentStatus: "paid",
      status: "confirmed",
    })
      .select("+confirmationTokenHash confirmationExpiresAt")
      .lean<{
        confirmationExpiresAt?: Date | null;
        confirmationTokenHash?: string | null;
      }>()
      .exec();

    if (
      access?.confirmationTokenHash !== input.tokenHash ||
      access.confirmationExpiresAt === null ||
      access.confirmationExpiresAt === undefined
    ) {
      throw new Error("Order confirmation access could not be established.");
    }

    return access.confirmationExpiresAt;
  }

  public async recordCheckoutPayment(
    input: Readonly<{
      brandId: string;
      checkoutIdempotencyKey: string;
      now: Date;
      payment: CheckoutPaymentResult;
    }>,
  ): Promise<CheckoutOrderRecord> {
    const terminal = input.payment.paymentStatus !== "pending";
    const order = await OrderModel.findOneAndUpdate(
      {
        brandId: new MongooseTypes.ObjectId(input.brandId),
        checkoutIdempotencyKey: input.checkoutIdempotencyKey,
        paymentStatus: "pending",
        status: "payment_pending",
      },
      {
        $set: {
          ...(input.payment.providerOrderId === undefined ? { paymentReference: input.payment.paymentReference } : { paymentProviderOrderId: input.payment.providerOrderId }),
          paymentStatus: input.payment.paymentStatus,
          status:
            input.payment.paymentStatus === "paid"
              ? "confirmed"
              : terminal
                ? "cancelled"
                : "payment_pending",
          ...(input.payment.paymentStatus === "paid"
            ? { placedAt: input.now }
            : terminal
              ? { cancelledAt: input.now }
              : {}),
        },
      },
      { new: true, runValidators: true },
    )
      .select("+checkoutFingerprint +checkoutIdempotencyKey")
      .select("+anonymousCartId")
      .lean<CheckoutOrderLeanRecord>()
      .exec();

    if (order !== null) return mapCheckoutOrder(order);

    const existing = await this.findCheckoutOrder(
      input.brandId,
      input.checkoutIdempotencyKey,
    );

    if (existing === null) {
      throw new Error("Checkout order disappeared during payment settlement.");
    }

    return existing;
  }
}
