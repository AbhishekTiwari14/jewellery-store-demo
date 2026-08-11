import {
  FULFILMENT_STATUSES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
} from "@jewellery/contracts";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import {
  baseSchemaOptions,
  nonNegativeIntegerField,
  requiredString,
  safeIntegerValidator,
} from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

const immutableOrderPaths = [
  "anonymousCartId",
  "checkoutFingerprint",
  "checkoutIdempotencyKey",
  "currency",
  "customerSnapshot",
  "discountCode",
  "discountPaise",
  "items",
  "orderNumber",
  "reservationExpiresAt",
  "shippingAddressSnapshot",
  "shippingPaise",
  "subtotalPaise",
  "taxPaise",
  "totalPaise",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isImmutableOrderPath(path: string): boolean {
  return immutableOrderPaths.some(
    (immutablePath) =>
      path === immutablePath || path.startsWith(`${immutablePath}.`),
  );
}

function updateTouchesOrderSnapshot(update: unknown): boolean {
  if (!isRecord(update)) {
    return false;
  }

  for (const [key, value] of Object.entries(update)) {
    if (key.startsWith("$") && isRecord(value)) {
      if (Object.keys(value).some(isImmutableOrderPath)) {
        return true;
      }
      continue;
    }

    if (isImmutableOrderPath(key)) {
      return true;
    }
  }

  return false;
}

const orderVariantSnapshotSchema = new Schema(
  {
    colour: requiredString,
    finish: requiredString,
    material: requiredString,
    size: { default: null, trim: true, type: String },
    title: requiredString,
  },
  { _id: false, strict: "throw" },
);

const orderLineItemSchema = new Schema(
  {
    imageUrl: { default: null, trim: true, type: String },
    inventoryItemId: { required: true, type: Schema.Types.ObjectId },
    lineTotalPaise: nonNegativeIntegerField(),
    productId: { required: true, type: Schema.Types.ObjectId },
    productName: requiredString,
    quantity: {
      max: 99,
      min: 1,
      required: true,
      type: Number,
      validate: safeIntegerValidator,
    },
    sku: { ...requiredString, uppercase: true },
    unitPricePaise: nonNegativeIntegerField(),
    variant: { required: true, type: orderVariantSnapshotSchema },
    variantId: { required: true, type: Schema.Types.ObjectId },
  },
  { _id: false, strict: "throw" },
);

const customerSnapshotSchema = new Schema(
  {
    email: { ...requiredString, lowercase: true },
    name: requiredString,
    phone: requiredString,
  },
  { _id: false, strict: "throw" },
);

const addressSnapshotSchema = new Schema(
  {
    city: requiredString,
    countryCode: { default: "IN", enum: ["IN"], type: String },
    line1: requiredString,
    line2: { default: null, trim: true, type: String },
    postalCode: requiredString,
    recipientName: requiredString,
    state: requiredString,
  },
  { _id: false, strict: "throw" },
);

export const orderSchema = new Schema(
  {
    anonymousCartId: { default: null, immutable: true, select: false, trim: true, type: String },
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    cancelledAt: { default: null, type: Date },
    checkoutFingerprint: {
      default: null,
      immutable: true,
      select: false,
      trim: true,
      type: String,
    },
    checkoutIdempotencyKey: {
      default: null,
      immutable: true,
      select: false,
      trim: true,
      type: String,
    },
    confirmationExpiresAt: { default: null, type: Date },
    confirmationTokenHash: {
      default: null,
      select: false,
      trim: true,
      type: String,
    },
    currency: { default: "INR", enum: ["INR"], type: String },
    customerId: { default: null, ref: "Customer", type: Schema.Types.ObjectId },
    customerSnapshot: { immutable: true, required: true, type: customerSnapshotSchema },
    discountCode: { default: null, immutable: true, trim: true, type: String },
    discountPaise: { ...nonNegativeIntegerField(), immutable: true },
    demoSimulationId: { default: null, ref: "DemoSimulationRun", type: Schema.Types.ObjectId },
    fulfilmentStatus: {
      default: "unfulfilled",
      enum: FULFILMENT_STATUSES,
      type: String,
    },
    items: { immutable: true, required: true, type: [orderLineItemSchema] },
    orderNumber: { ...requiredString, uppercase: true },
    paymentProvider: { default: null, trim: true, type: String },
    paymentProviderOrderId: { default: null, trim: true, type: String },
    paymentReference: { default: null, trim: true, type: String },
    paymentStatus: { default: "pending", enum: PAYMENT_STATUSES, type: String },
    placedAt: { default: null, type: Date },
    reservationExpiresAt: { default: null, immutable: true, type: Date },
    refundedAt: { default: null, type: Date },
    shippingAddressSnapshot: {
      immutable: true,
      required: true,
      type: addressSnapshotSchema,
    },
    shippingPaise: { ...nonNegativeIntegerField(), immutable: true },
    status: { default: "draft", enum: ORDER_STATUSES, type: String },
    subtotalPaise: { ...nonNegativeIntegerField(), immutable: true },
    taxPaise: { ...nonNegativeIntegerField(), immutable: true },
    totalPaise: { ...nonNegativeIntegerField(), immutable: true },
  },
  baseSchemaOptions,
);

orderSchema.pre("validate", function validateOrderTotals() {
  let calculatedSubtotal = 0;

  for (const item of this.items) {
    const expectedLineTotal = item.unitPricePaise * item.quantity;

    if (!Number.isSafeInteger(expectedLineTotal)) {
      this.invalidate("items", `Line total for SKU ${item.sku} is not a safe integer.`);
      continue;
    }

    if (item.lineTotalPaise !== expectedLineTotal) {
      this.invalidate(
        "items",
        `Line total for SKU ${item.sku} must equal unit price multiplied by quantity.`,
      );
    }

    calculatedSubtotal += item.lineTotalPaise;
  }

  if (this.subtotalPaise !== calculatedSubtotal) {
    this.invalidate("subtotalPaise", "Subtotal must equal the sum of line totals.");
  }

  const expectedTotal =
    this.subtotalPaise -
    this.discountPaise +
    this.shippingPaise +
    this.taxPaise;

  if (!Number.isSafeInteger(expectedTotal) || expectedTotal < 0) {
    this.invalidate("totalPaise", "Calculated order total is invalid.");
  } else if (this.totalPaise !== expectedTotal) {
    this.invalidate("totalPaise", "Total does not match the order amount breakdown.");
  }
});

orderSchema.pre("save", function preventOrderSnapshotSave() {
  if (
    !this.isNew &&
    immutableOrderPaths.some((path) => this.isModified(path))
  ) {
    throw new Error("Order snapshots and trusted totals are immutable.");
  }
});

orderSchema.pre(
  ["findOneAndReplace", "findOneAndUpdate", "replaceOne", "updateMany", "updateOne"],
  function preventOrderSnapshotUpdate() {
    if (updateTouchesOrderSnapshot(this.getUpdate())) {
      throw new Error("Order snapshots and trusted totals are immutable.");
    }
  },
);

orderSchema.index(
  { brandId: 1, orderNumber: 1 },
  { name: "order_brand_number_unique", unique: true },
);
orderSchema.index(
  { paymentProvider: 1, paymentProviderOrderId: 1 },
  { name: "order_provider_order_unique", partialFilterExpression: { paymentProviderOrderId: { $type: "string" } }, unique: true },
);
orderSchema.index(
  { confirmationTokenHash: 1 },
  {
    name: "order_confirmation_token_unique",
    partialFilterExpression: { confirmationTokenHash: { $type: "string" } },
    unique: true,
  },
);
orderSchema.index(
  { brandId: 1, checkoutIdempotencyKey: 1 },
  {
    name: "order_checkout_idempotency_unique",
    partialFilterExpression: { checkoutIdempotencyKey: { $type: "string" } },
    unique: true,
  },
);
orderSchema.index(
  { brandId: 1, status: 1, createdAt: -1 },
  { name: "order_status_created" },
);
orderSchema.index(
  { brandId: 1, paymentStatus: 1, fulfilmentStatus: 1 },
  { name: "order_payment_fulfilment" },
);
orderSchema.index(
  { brandId: 1, customerId: 1, createdAt: -1 },
  { name: "order_customer_history" },
);
orderSchema.index({ brandId: 1, demoSimulationId: 1 }, { name: "order_demo_run", partialFilterExpression: { demoSimulationId: { $type: "objectId" } } });

export type Order = InferSchemaType<typeof orderSchema>;
export const OrderModel =
  (models.Order as Model<Order> | undefined) ?? model<Order>("Order", orderSchema);
