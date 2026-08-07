import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

export const insightSchema = new Schema(
  {
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    evidence: { default: () => [], type: [String] },
    expiresAt: { default: null, type: Date },
    generatedAt: { default: Date.now, required: true, type: Date },
    insightKey: requiredString,
    periodEnd: { required: true, type: Date },
    periodStart: { required: true, type: Date },
    status: {
      default: "active",
      enum: ["active", "acted_on", "dismissed"],
      type: String,
    },
    suggestedExperiment: { default: null, trim: true, type: String },
    summary: requiredString,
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
