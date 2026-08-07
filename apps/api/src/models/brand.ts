import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

const contactSchema = new Schema(
  {
    email: { ...requiredString, lowercase: true },
    instagramUrl: { default: null, trim: true, type: String },
    phone: requiredString,
    whatsappPhone: { default: null, trim: true, type: String },
  },
  { _id: false, strict: "throw" },
);

const themeSchema = new Schema(
  {
    accentColour: requiredString,
    backgroundColour: requiredString,
    bodyFontFamily: requiredString,
    headingFontFamily: requiredString,
    primaryColour: requiredString,
    secondaryColour: requiredString,
    textColour: requiredString,
  },
  { _id: false, strict: "throw" },
);

const featureFlagsSchema = new Schema(
  {
    analyticsEnabled: { default: true, type: Boolean },
    discountCodesEnabled: { default: true, type: Boolean },
    orderTrackingEnabled: { default: true, type: Boolean },
    searchEnabled: { default: true, type: Boolean },
  },
  { _id: false, strict: "throw" },
);

export const brandSchema = new Schema(
  {
    brandKey: { ...requiredString, lowercase: true },
    contact: { required: true, type: contactSchema },
    currency: { default: "INR", enum: ["INR"], type: String },
    deletedAt: { default: null, type: Date },
    faviconUrl: { default: null, trim: true, type: String },
    features: { default: () => ({}), type: featureFlagsSchema },
    legalName: { default: null, trim: true, type: String },
    locale: { default: "en-IN", enum: ["en-IN"], type: String },
    logoUrl: { default: null, trim: true, type: String },
    name: requiredString,
    tagline: { default: null, trim: true, type: String },
    theme: { required: true, type: themeSchema },
    timezone: { default: "Asia/Kolkata", type: String },
  },
  baseSchemaOptions,
);

brandSchema.index({ brandKey: 1 }, { name: "brand_key_unique", unique: true });

export type Brand = InferSchemaType<typeof brandSchema>;
export const BrandModel =
  (models.Brand as Model<Brand> | undefined) ?? model<Brand>("Brand", brandSchema);
