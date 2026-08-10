import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString, safeIntegerValidator } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

export const reportDeliverySchema = new Schema(
  {
    attemptedAt: { required: true, type: Date },
    attemptNumber: { min: 1, required: true, type: Number, validate: safeIntegerValidator },
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    errorCode: { default: null, trim: true, type: String },
    idempotencyKey: { ...requiredString, immutable: true, select: false },
    kind: { enum: ["initial", "resend"], immutable: true, required: true, type: String },
    provider: { enum: ["console", "resend", "test"], immutable: true, required: true, type: String },
    providerMessageId: { default: null, trim: true, type: String },
    recipientHash: { ...requiredString, immutable: true },
    reportId: { immutable: true, ref: "Report", required: true, type: Schema.Types.ObjectId },
    reportVersion: { min: 1, required: true, type: Number, validate: safeIntegerValidator },
    sentAt: { default: null, type: Date },
    status: { default: "pending", enum: ["failed", "pending", "sent"], required: true, type: String },
  },
  baseSchemaOptions,
);

reportDeliverySchema.index(
  { brandId: 1, reportId: 1, idempotencyKey: 1, recipientHash: 1 },
  { name: "report_delivery_idempotency_unique", unique: true },
);
reportDeliverySchema.index(
  { brandId: 1, reportId: 1, attemptedAt: -1 },
  { name: "report_delivery_report_attempted" },
);

export type ReportDelivery = InferSchemaType<typeof reportDeliverySchema>;
export const ReportDeliveryModel =
  (models.ReportDelivery as Model<ReportDelivery> | undefined) ??
  model<ReportDelivery>("ReportDelivery", reportDeliverySchema);
