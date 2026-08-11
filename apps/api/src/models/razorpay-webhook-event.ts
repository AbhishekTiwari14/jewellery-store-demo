import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

export const razorpayWebhookEventSchema = new Schema({
  attempts: { default: 1, min: 1, required: true, type: Number },
  brandId: { default: null, index: true, ref: "Brand", type: Schema.Types.ObjectId },
  errorCode: { default: null, trim: true, type: String },
  eventId: requiredString,
  eventType: requiredString,
  payloadHash: requiredString,
  processedAt: { default: null, type: Date },
  receivedAt: { required: true, type: Date },
  status: { default: "processing", enum: ["failed", "ignored", "processed", "processing"], type: String },
}, baseSchemaOptions);

razorpayWebhookEventSchema.index({ eventId: 1 }, { name: "razorpay_event_id_unique", unique: true });
razorpayWebhookEventSchema.index({ status: 1, receivedAt: -1 }, { name: "razorpay_event_status_received" });

export type RazorpayWebhookEvent = InferSchemaType<typeof razorpayWebhookEventSchema>;
export const RazorpayWebhookEventModel = (models.RazorpayWebhookEvent as Model<RazorpayWebhookEvent> | undefined) ?? model<RazorpayWebhookEvent>("RazorpayWebhookEvent", razorpayWebhookEventSchema);
