import { DEMO_SCENARIOS } from "@jewellery/contracts";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

const countsSchema = new Schema({
  carts: { min: 0, required: true, type: Number },
  checkouts: { min: 0, required: true, type: Number },
  failures: { min: 0, required: true, type: Number },
  purchases: { min: 0, required: true, type: Number },
  refunds: { min: 0, required: true, type: Number },
  repeatCustomers: { min: 0, required: true, type: Number },
  views: { min: 0, required: true, type: Number },
  visitors: { min: 0, required: true, type: Number },
}, { _id: false, strict: "throw" });

const inventoryAdjustmentSchema = new Schema({
  delta: { max: -1, required: true, type: Number },
  inventoryItemId: { ref: "InventoryItem", required: true, type: Schema.Types.ObjectId },
}, { _id: false, strict: "throw" });

export const demoSimulationRunSchema = new Schema({
  actorAdminUserId: { ref: "AdminUser", required: true, type: Schema.Types.ObjectId },
  brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
  counts: { required: true, type: countsSchema },
  from: { required: true, type: Date },
  inventoryAdjustments: { default: () => [], type: [inventoryAdjustmentSchema] },
  reportIds: { default: () => [], ref: "Report", type: [Schema.Types.ObjectId] },
  resetAt: { default: null, type: Date },
  scenario: { enum: DEMO_SCENARIOS, required: true, type: String },
  seed: requiredString,
  semanticChecksum: { match: /^[a-f\d]{64}$/, required: true, type: String },
  status: { default: "active", enum: ["active", "reset"], type: String },
  to: { required: true, type: Date },
}, baseSchemaOptions);

demoSimulationRunSchema.index({ brandId: 1, status: 1, createdAt: -1 }, { name: "demo_run_brand_status" });
demoSimulationRunSchema.index({ brandId: 1, semanticChecksum: 1 }, { name: "demo_run_active_checksum_unique", partialFilterExpression: { status: "active" }, unique: true });

export type DemoSimulationRun = InferSchemaType<typeof demoSimulationRunSchema>;
export const DemoSimulationRunModel =
  (models.DemoSimulationRun as Model<DemoSimulationRun> | undefined) ??
  model<DemoSimulationRun>("DemoSimulationRun", demoSimulationRunSchema);
