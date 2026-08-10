import { ADMIN_ANALYTICS_METRIC_KEYS, BUSINESS_INSIGHT_RULE_IDS, REPORT_TYPES } from "@jewellery/contracts";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, nonNegativeIntegerField, requiredString, safeIntegerValidator } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

const periodSchema = new Schema({ from: requiredString, to: requiredString }, { _id: false, strict: "throw" });
const reportKpiSchema = new Schema({
  definition: requiredString,
  key: { enum: ADMIN_ANALYTICS_METRIC_KEYS, required: true, type: String },
  label: requiredString,
  unit: { enum: ["count", "currency_paise", "percent"], required: true, type: String },
  value: { min: 0, required: true, type: Number },
}, { _id: false, strict: "throw" });
const reportComparisonSchema = new Schema({
  changePercent: { default: null, type: Number },
  definition: requiredString,
  key: { enum: ADMIN_ANALYTICS_METRIC_KEYS, required: true, type: String },
  label: requiredString,
  previousValue: { min: 0, required: true, type: Number },
  unit: { enum: ["count", "currency_paise", "percent"], required: true, type: String },
  value: { min: 0, required: true, type: Number },
}, { _id: false, strict: "throw" });
const funnelSchema = new Schema({
  count: nonNegativeIntegerField(), definition: requiredString,
  key: { enum: ["sessions", "product_views", "cart_adds", "checkouts", "orders"], required: true, type: String },
  label: requiredString, ratePercent: { min: 0, required: true, type: Number },
}, { _id: false, strict: "throw" });
const breakdownSchema = new Schema({
  cartAdds: nonNegativeIntegerField(), checkouts: nonNegativeIntegerField(), key: requiredString, label: requiredString,
  orders: nonNegativeIntegerField(), revenuePaise: nonNegativeIntegerField(), sessions: nonNegativeIntegerField(), views: nonNegativeIntegerField(),
}, { _id: false, strict: "throw" });
const inventoryRiskSchema = new Schema({
  available: nonNegativeIntegerField(), id: requiredString, label: requiredString, lowStockThreshold: nonNegativeIntegerField(),
  risk: { enum: ["low_stock", "out_of_stock"], required: true, type: String }, sku: requiredString,
}, { _id: false, strict: "throw" });
const supportingNumberSchema = new Schema({ key: requiredString, label: requiredString, unit: { enum: ["count", "percent", "units"], required: true, type: String }, value: { min: 0, required: true, type: Number } }, { _id: false, strict: "throw" });
const insightSchema = new Schema({
  comparisonPeriod: { current: { required: true, type: periodSchema }, previous: { required: true, type: periodSchema } },
  confidence: { basis: requiredString, level: { enum: ["high", "medium", "low"], required: true, type: String }, score: { max: 1, min: 0, required: true, type: Number } },
  generatedAt: requiredString, id: requiredString, insightKey: requiredString, observation: requiredString,
  priority: { enum: ["high", "medium", "low"], required: true, type: String }, ruleId: { enum: BUSINESS_INSIGHT_RULE_IDS, required: true, type: String },
  status: { enum: ["active", "dismissed", "resolved"], required: true, type: String },
  subject: { id: requiredString, label: requiredString, type: { enum: ["inventory", "product", "source", "store"], required: true, type: String } },
  suggestedExperiments: { default: () => [], type: [String] }, supportingNumbers: { default: () => [], type: [supportingNumberSchema] }, title: requiredString,
}, { _id: false, strict: "throw" });
const snapshotSchema = new Schema({
  comparisons: { default: () => [], type: [reportComparisonSchema] }, executiveSummary: requiredString,
  funnel: { default: () => [], type: [funnelSchema] }, insights: { default: () => [], type: [insightSchema] },
  inventoryRisks: { default: () => [], type: [inventoryRiskSchema] }, kpis: { default: () => [], type: [reportKpiSchema] },
  previousPeriod: { required: true, type: periodSchema }, products: { default: () => [], type: [breakdownSchema] },
  sources: { default: () => [], type: [breakdownSchema] }, timezone: requiredString,
}, { _id: false, strict: "throw" });

export const reportSchema = new Schema({
  brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
  deliveredAt: { default: null, type: Date }, deliveryStatus: { default: "not_requested", enum: ["not_requested", "pending", "sent", "failed"], type: String },
  errorMessage: { default: null, trim: true, type: String }, fileUrl: { default: null, trim: true, type: String },
  generatedAt: { default: null, type: Date }, periodEnd: { required: true, type: Date }, periodStart: { required: true, type: Date },
  snapshot: { default: null, type: snapshotSchema }, status: { default: "pending", enum: ["pending", "generating", "ready", "failed"], type: String },
  type: { enum: REPORT_TYPES, required: true, type: String }, version: { default: 1, min: 1, required: true, type: Number, validate: safeIntegerValidator },
}, baseSchemaOptions);

reportSchema.pre("validate", function validateReadySnapshot() {
  if (this.status === "ready" && (this.snapshot == null || this.generatedAt == null)) this.invalidate("snapshot", "Ready reports require a generated snapshot and timestamp.");
  if (this.status === "failed" && (this.errorMessage == null || this.errorMessage.length === 0)) this.invalidate("errorMessage", "Failed reports require an error message.");
});

reportSchema.index({ brandId: 1, type: 1, periodStart: 1, periodEnd: 1 }, { name: "report_period_unique", unique: true });
reportSchema.index({ brandId: 1, status: 1, createdAt: -1 }, { name: "report_status_created" });
reportSchema.index({ brandId: 1, deliveryStatus: 1, createdAt: -1 }, { name: "report_delivery_created" });

export type Report = InferSchemaType<typeof reportSchema>;
export const ReportModel = (models.Report as Model<Report> | undefined) ?? model<Report>("Report", reportSchema);
