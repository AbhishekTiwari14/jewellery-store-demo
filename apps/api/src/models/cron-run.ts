import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, nonNegativeIntegerField, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

const errorSchema = new Schema({
  brandId: { default: null, ref: "Brand", type: Schema.Types.ObjectId },
  code: requiredString,
  message: requiredString,
  stage: { enum: ["brand_discovery", "inventory_release", "rollup", "report_generation", "report_delivery"], required: true, type: String },
}, { _id: false, strict: "throw" });

const reportOutcomeSchema = new Schema({
  reportId: { default: null, ref: "Report", type: Schema.Types.ObjectId },
  status: { enum: ["sent", "failed"], required: true, type: String },
  type: { enum: ["daily", "weekly", "monthly"], required: true, type: String },
}, { _id: false, strict: "throw" });

const brandResultSchema = new Schema({
  brandId: { ref: "Brand", required: true, type: Schema.Types.ObjectId },
  localDate: requiredString,
  reports: { default: () => [], type: [reportOutcomeSchema] },
  rollupDay: requiredString,
  rollupGenerated: { required: true, type: Boolean },
  status: { enum: ["completed", "failed"], required: true, type: String },
  timezone: requiredString,
}, { _id: false, strict: "throw" });

const summarySchema = new Schema({
  brandsFailed: nonNegativeIntegerField(), brandsProcessed: nonNegativeIntegerField(), reportEmailsSent: nonNegativeIntegerField(),
  reportsFailed: nonNegativeIntegerField(), reportsGenerated: nonNegativeIntegerField(), reservationsAlreadyProcessed: nonNegativeIntegerField(),
  reservationsReleased: nonNegativeIntegerField(), reservationsScanned: nonNegativeIntegerField(), rollupsGenerated: nonNegativeIntegerField(),
}, { _id: false, strict: "throw" });

export const cronRunSchema = new Schema({
  brandResults: { default: () => [], type: [brandResultSchema] },
  completedAt: { default: null, type: Date },
  runErrors: { default: () => [], type: [errorSchema] },
  runKey: { immutable: true, required: true, type: Date },
  startedAt: { immutable: true, required: true, type: Date },
  status: { default: "running", enum: ["running", "completed", "partial_failed", "failed"], required: true, type: String },
  summary: { required: true, type: summarySchema },
}, baseSchemaOptions);

cronRunSchema.index({ runKey: 1 }, { name: "cron_run_key_unique", unique: true });
cronRunSchema.index({ "brandResults.brandId": 1, startedAt: -1 }, { name: "cron_run_brand_started" });

export type CronRun = InferSchemaType<typeof cronRunSchema>;
export const CronRunModel = (models.CronRun as Model<CronRun> | undefined) ?? model<CronRun>("CronRun", cronRunSchema);
