import mongoose, { type InferSchemaType, type Model } from "mongoose";

import {
  baseSchemaOptions,
  nonNegativeIntegerField,
  requiredString,
} from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

export const customerSchema = new Schema(
  {
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    deletedAt: { default: null, type: Date },
    demoSimulationId: { default: null, ref: "DemoSimulationRun", type: Schema.Types.ObjectId },
    email: { ...requiredString, lowercase: true },
    firstOrderAt: { default: null, type: Date },
    lastOrderAt: { default: null, type: Date },
    lifetimeValuePaise: { ...nonNegativeIntegerField(), default: 0 },
    marketingConsent: { default: false, type: Boolean },
    name: requiredString,
    orderCount: { ...nonNegativeIntegerField(), default: 0 },
    phone: { default: null, trim: true, type: String },
  },
  baseSchemaOptions,
);

customerSchema.index(
  { brandId: 1, email: 1 },
  { name: "customer_brand_email_unique", unique: true },
);
customerSchema.index(
  { brandId: 1, lastOrderAt: -1 },
  { name: "customer_recent_order" },
);
customerSchema.index({ brandId: 1, demoSimulationId: 1 }, { name: "customer_demo_run", partialFilterExpression: { demoSimulationId: { $type: "objectId" } } });

export type Customer = InferSchemaType<typeof customerSchema>;
export const CustomerModel =
  (models.Customer as Model<Customer> | undefined) ??
  model<Customer>("Customer", customerSchema);
