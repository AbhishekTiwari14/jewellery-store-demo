import { BUSINESS_INSIGHT_RULE_IDS } from "@jewellery/contracts";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

const supportingNumberSchema = new Schema(
  {
    key: requiredString,
    label: requiredString,
    unit: { enum: ["count", "percent", "units"], required: true, type: String },
    value: { min: 0, required: true, type: Number },
  },
  { _id: false, strict: "throw" },
);

const periodSchema = new Schema(
  { from: requiredString, to: requiredString },
  { _id: false, strict: "throw" },
);

const confidenceSchema = new Schema(
  {
    basis: requiredString,
    level: { enum: ["high", "medium", "low"], required: true, type: String },
    score: { max: 1, min: 0, required: true, type: Number },
  },
  { _id: false, strict: "throw" },
);

const subjectSchema = new Schema(
  {
    id: requiredString,
    label: requiredString,
    type: { enum: ["inventory", "product", "source", "store"], required: true, type: String },
  },
  { _id: false, strict: "throw" },
);

export const insightSchema = new Schema(
  {
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    comparisonPeriod: {
      current: { required: true, type: periodSchema },
      previous: { required: true, type: periodSchema },
    },
    confidence: { required: true, type: confidenceSchema },
    expiresAt: { default: null, type: Date },
    generatedAt: { default: Date.now, required: true, type: Date },
    insightKey: requiredString,
    observation: requiredString,
    periodEnd: { required: true, type: Date },
    periodStart: { required: true, type: Date },
    priority: { enum: ["high", "medium", "low"], required: true, type: String },
    ruleId: { enum: BUSINESS_INSIGHT_RULE_IDS, required: true, type: String },
    status: {
      default: "active",
      enum: ["active", "dismissed", "resolved"],
      type: String,
    },
    subject: { required: true, type: subjectSchema },
    suggestedExperiments: { required: true, type: [String], validate: { message: "Insights require at least one suggested experiment.", validator: (values: readonly string[]) => values.length > 0 } },
    supportingNumbers: { required: true, type: [supportingNumberSchema], validate: { message: "Insights require supporting numbers.", validator: (values: readonly unknown[]) => values.length > 0 } },
    title: requiredString,
  },
  baseSchemaOptions,
);

insightSchema.index(
  { brandId: 1, insightKey: 1, periodStart: 1, periodEnd: 1 },
  { name: "insight_period_unique", unique: true },
);
insightSchema.index(
  { brandId: 1, status: 1, generatedAt: -1 },
  { name: "insight_status_generated" },
);

export type Insight = InferSchemaType<typeof insightSchema>;
export const InsightModel =
  (models.Insight as Model<Insight> | undefined) ??
  model<Insight>("Insight", insightSchema);
