import type { HydratedDocument, Types } from "mongoose";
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
  brandId: string;
  checkoutFingerprint: string;
  checkoutIdempotencyKey: string;
  currency: "INR";
  discountPaise: number;
  items: readonly OrderSnapshotItem[];
  orderNumber: string;
  paymentReference?: string;
  paymentStatus:
    | "authorized"
    | "cancelled"
    | "failed"
    | "paid"
    | "partially_refunded"
    | "pending"
    | "refunded";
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
}>;

export interface OrderRepositoryPort {
  createPendingCheckoutOrder(input: OrderCreateInput): Promise<CheckoutOrderRecord>;
  findCheckoutOrder(
    brandId: string,
    checkoutIdempotencyKey: string,
  ): Promise<CheckoutOrderRecord | null>;
  recordCheckoutPayment(input: Readonly<{
    brandId: string;
    checkoutIdempotencyKey: string;
    now: Date;
    payment: CheckoutPaymentResult;
  }>): Promise<CheckoutOrderRecord>;
}

type CheckoutOrderLeanRecord = Omit<
  CheckoutOrderRecord,
  "_id" | "brandId" | "items" | "paymentReference"
> &
  Readonly<{
    _id: Types.ObjectId;
    brandId: Types.ObjectId;
    paymentReference?: string | null;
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
    brandId: order.brandId.toString(),
    checkoutFingerprint: order.checkoutFingerprint,
    checkoutIdempotencyKey: order.checkoutIdempotencyKey,
    currency: order.currency,
    discountPaise: order.discountPaise,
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
    paymentStatus: order.paymentStatus,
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
      .lean<CheckoutOrderLeanRecord>()
      .exec();

    return order === null ? null : mapCheckoutOrder(order);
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
          paymentReference: input.payment.paymentReference,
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
