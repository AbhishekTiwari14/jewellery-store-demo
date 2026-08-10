import { ADMIN_ORDER_EVENT_TYPES } from "@jewellery/contracts";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

export const adminOrderEventSchema = new Schema(
  {
    actorAdminUserId: { immutable: true, ref: "AdminUser", required: true, type: Schema.Types.ObjectId },
    actorEmail: { ...requiredString, immutable: true, lowercase: true },
    actorName: { ...requiredString, immutable: true },
    brandId: { immutable: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    eventType: { enum: ADMIN_ORDER_EVENT_TYPES, immutable: true, required: true, type: String },
    fromStatus: { default: null, immutable: true, trim: true, type: String },
    message: { ...requiredString, immutable: true },
    occurredAt: { default: Date.now, immutable: true, required: true, type: Date },
    operationId: { ...requiredString, immutable: true },
    orderId: { immutable: true, ref: "Order", required: true, type: Schema.Types.ObjectId },
    toStatus: { default: null, immutable: true, trim: true, type: String },
  },
  { strict: "throw", timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

adminOrderEventSchema.pre("save", function preventEventSaveMutation() {
  if (!this.isNew) throw new Error("Admin order timeline events are immutable.");
});
adminOrderEventSchema.pre(
  ["deleteMany", "deleteOne", "findOneAndDelete", "findOneAndReplace", "findOneAndUpdate", "replaceOne", "updateMany", "updateOne"],
  function preventEventQueryMutation() {
    throw new Error("Admin order timeline events are immutable.");
  },
);
adminOrderEventSchema.index(
  { brandId: 1, orderId: 1, operationId: 1 },
  { name: "admin_order_event_operation_unique", unique: true },
);
adminOrderEventSchema.index(
  { brandId: 1, orderId: 1, occurredAt: 1 },
  { name: "admin_order_event_timeline" },
);

export type AdminOrderEvent = InferSchemaType<typeof adminOrderEventSchema>;
export const AdminOrderEventModel =
  (models.AdminOrderEvent as Model<AdminOrderEvent> | undefined) ??
  model<AdminOrderEvent>("AdminOrderEvent", adminOrderEventSchema);
