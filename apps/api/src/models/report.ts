import { REPORT_TYPES } from "@jewellery/contracts";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

const reportMetricSchema = new Schema(
  {
    key: requiredString,
    value: { required: true, type: Number },
  },
  { _id: false, strict: "throw" },
);

const reportComparisonSchema = new Schema(
  {
    currentValue: { required: true, type: Number },
    key: requiredString,
    percentChange: { default: null, type: Number },
    previousValue: { required: true, type: Number },
  },
  { _id: false, strict: "throw" },
);

const reportInsightSnapshotSchema = new Schema(
  {
    insightId: { required: true, type: Schema.Types.ObjectId },
    suggestedExperiment: { default: null, trim: true, type: String },
    summary: requiredString,
    title: requiredString,
  },
  { _id: false, strict: "throw" },
);

export const reportSchema = new Schema(
  {
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    comparisons: { default: () => [], type: [reportComparisonSchema] },
    deliveredAt: { default: null, type: Date },
    deliveryStatus: {
      default: "not_requested",
      enum: ["not_requested", "pending", "sent", "failed"],
      type: String,
    },
    errorMessage: { default: null, trim: true, type: String },
    fileUrl: { default: null, trim: true, type: String },
    generatedAt: { default: null, type: Date },
    insights: { default: () => [], type: [reportInsightSnapshotSchema] },
    metrics: { default: () => [], type: [reportMetricSchema] },
    periodEnd: { required: true, type: Date },
    periodStart: { required: true, type: Date },
    status: {
      default: "pending",
      enum: ["pending", "generating", "ready", "failed"],
      type: String,
    },
    type: { enum: REPORT_TYPES, required: true, type: String },
  },
  baseSchemaOptions,
);

reportSchema.index(
  { brandId: 1, type: 1, periodStart: 1, periodEnd: 1 },
  { name: "report_period_unique", unique: true },
);
reportSchema.index(
  { brandId: 1, status: 1, createdAt: -1 },
  { name: "report_status_created" },
);
reportSchema.index(
  { brandId: 1, deliveryStatus: 1, createdAt: -1 },
  { name: "report_delivery_created" },
);

export type Report = InferSchemaType<typeof reportSchema>;
export const ReportModel =
  (models.Report as Model<Report> | undefined) ??
  model<Report>("Report", reportSchema);
