import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

export const emailDeliverySchema = new Schema(
  {
    attemptCount: { default: 0, min: 0, required: true, type: Number },
    brandId: {
      index: true,
      ref: "Brand",
      required: true,
      type: Schema.Types.ObjectId,
    },
    errorCode: { default: null, trim: true, type: String },
    idempotencyKey: { ...requiredString, immutable: true },
    lastAttemptAt: { default: null, type: Date },
    orderId: {
      immutable: true,
      ref: "Order",
      required: true,
      type: Schema.Types.ObjectId,
    },
    provider: {
      enum: ["console", "resend", "test"],
      immutable: true,
      required: true,
      type: String,
    },
    providerMessageId: { default: null, trim: true, type: String },
    recipientHash: { ...requiredString, immutable: true, select: false },
    sentAt: { default: null, type: Date },
    status: {
      default: "pending",
      enum: ["failed", "pending", "sent"],
      required: true,
      type: String,
    },
    type: {
      enum: ["order_confirmation", "payment_failure"],
      immutable: true,
      required: true,
      type: String,
    },
  },
  baseSchemaOptions,
);

emailDeliverySchema.index(
  { brandId: 1, idempotencyKey: 1 },
  { name: "email_delivery_idempotency_unique", unique: true },
);
emailDeliverySchema.index(
  { brandId: 1, orderId: 1, type: 1 },
  { name: "email_delivery_order_type" },
);
emailDeliverySchema.index(
  { status: 1, createdAt: 1 },
  { name: "email_delivery_status_created" },
);

export type EmailDelivery = InferSchemaType<typeof emailDeliverySchema>;
export const EmailDeliveryModel =
  (models.EmailDelivery as Model<EmailDelivery> | undefined) ??
  model<EmailDelivery>("EmailDelivery", emailDeliverySchema);
