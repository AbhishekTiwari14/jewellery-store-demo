import { ANALYTICS_EVENT_NAMES } from "@jewellery/analytics";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

const analyticsPropertySchema = new Schema(
  {
    booleanValue: { default: null, type: Boolean },
    key: {
      ...requiredString,
      validate: {
        message: "Analytics property keys must not identify sensitive data.",
        validator: (key: string): boolean =>
          !/(?:address|card|email|password|phone|private.?note|token|upi)/i.test(key),
      },
    },
    numberValue: { default: null, type: Number },
    stringValue: { default: null, trim: true, type: String },
    valueType: {
      enum: ["boolean", "null", "number", "string"],
      required: true,
      type: String,
    },
  },
  { _id: false, strict: "throw" },
);

analyticsPropertySchema.pre("validate", function validatePropertyValue() {
  const populatedValues = [
    this.booleanValue,
    this.numberValue,
    this.stringValue,
  ].filter((value) => value !== null);
  const expectedValueCount = this.valueType === "null" ? 0 : 1;

  if (populatedValues.length !== expectedValueCount) {
    this.invalidate(
      "valueType",
      "Analytics property value must match its declared type.",
    );
  }
});

export const analyticsEventSchema = new Schema(
  {
    anonymousId: { default: null, trim: true, type: String },
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    customerId: { default: null, ref: "Customer", type: Schema.Types.ObjectId },
    demoSimulationId: { default: null, ref: "DemoSimulationRun", type: Schema.Types.ObjectId },
    name: {
      enum: Object.values(ANALYTICS_EVENT_NAMES),
      required: true,
      type: String,
    },
    eventId: { default: null, trim: true, type: String },
    occurredAt: { required: true, type: Date },
    properties: { default: () => [], type: [analyticsPropertySchema] },
    sessionId: { default: null, trim: true, type: String },
    source: { default: "client", enum: ["client", "server"], type: String },
    sourceKey: { default: null, trim: true, type: String },
  },
  baseSchemaOptions,
);

analyticsEventSchema.index(
  { brandId: 1, name: 1, occurredAt: -1 },
  { name: "analytics_event_name_time" },
);
analyticsEventSchema.index(
  { brandId: 1, sourceKey: 1 },
  {
    name: "analytics_event_source_unique",
    partialFilterExpression: { sourceKey: { $type: "string" } },
    unique: true,
  },
);
analyticsEventSchema.index(
  { brandId: 1, anonymousId: 1, occurredAt: -1 },
  { name: "analytics_event_anonymous_time" },
);
analyticsEventSchema.index(
  { brandId: 1, customerId: 1, occurredAt: -1 },
  { name: "analytics_event_customer_time" },
);
analyticsEventSchema.index({ brandId: 1, demoSimulationId: 1 }, { name: "analytics_event_demo_run", partialFilterExpression: { demoSimulationId: { $type: "objectId" } } });

const metricDimensionSchema = new Schema(
  {
    key: requiredString,
    value: requiredString,
  },
  { _id: false, strict: "throw" },
);

export const metricRollupSchema = new Schema(
  {
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    day: { required: true, type: Date },
    dimensionKey: { default: "all", required: true, trim: true, type: String },
    dimensions: { default: () => [], type: [metricDimensionSchema] },
    metricKey: requiredString,
    sampleCount: { default: 0, min: 0, required: true, type: Number },
    value: { required: true, type: Number },
  },
  baseSchemaOptions,
);

metricRollupSchema.index(
  { brandId: 1, metricKey: 1, day: 1, dimensionKey: 1 },
  { name: "metric_rollup_daily_unique", unique: true },
);
metricRollupSchema.index(
  { brandId: 1, day: -1 },
  { name: "metric_rollup_brand_day" },
);

export type AnalyticsEvent = InferSchemaType<typeof analyticsEventSchema>;
export type MetricRollup = InferSchemaType<typeof metricRollupSchema>;
export const AnalyticsEventModel =
  (models.AnalyticsEvent as Model<AnalyticsEvent> | undefined) ??
  model<AnalyticsEvent>("AnalyticsEvent", analyticsEventSchema);
export const MetricRollupModel =
  (models.MetricRollup as Model<MetricRollup> | undefined) ??
  model<MetricRollup>("MetricRollup", metricRollupSchema);
