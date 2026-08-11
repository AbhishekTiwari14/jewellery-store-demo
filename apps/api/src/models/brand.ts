import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

const contactSchema = new Schema(
  {
    email: { ...requiredString, lowercase: true },
    facebookUrl: { default: null, trim: true, type: String },
    instagramUrl: { default: null, trim: true, type: String },
    pinterestUrl: { default: null, trim: true, type: String },
    phone: requiredString,
    whatsappPhone: { default: null, trim: true, type: String },
    youtubeUrl: { default: null, trim: true, type: String },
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

const seoSchema = new Schema({
  description: { default: "Premium jewellery, thoughtfully presented.", type: String, trim: true },
  ogImageUrl: { default: null, type: String, trim: true },
  title: { default: "Jewellery Store", type: String, trim: true },
}, { _id: false, strict: "throw" });

const storefrontSectionSchema = new Schema({ body: requiredString, eyebrow: requiredString, heading: requiredString }, { _id: false, strict: "throw" });
const storefrontContentSchema = new Schema({
  announcement: { default: () => ({ enabled: true, text: "Jewellery, considered in every detail." }), type: new Schema({ enabled: { type: Boolean, required: true }, text: requiredString }, { _id: false, strict: "throw" }) },
  collections: { default: () => ({ body: "Distinct worlds, united by lasting detail.", eyebrow: "Signature stories", heading: "Explore the collections." }), type: storefrontSectionSchema },
  footerDescription: { default: "Jewellery selected with intention.", type: String, trim: true },
  hero: { default: () => ({ body: "A considered home for jewellery selected with intention.", eyebrow: "The jewellery atelier", heading: "Modern jewellery, thoughtfully composed.", primaryCtaLabel: "Explore collections", primaryCtaPath: "/collections", secondaryCtaLabel: "Search every piece", secondaryCtaPath: "/search" }), type: new Schema({ body: requiredString, eyebrow: requiredString, heading: requiredString, primaryCtaLabel: requiredString, primaryCtaPath: requiredString, secondaryCtaLabel: requiredString, secondaryCtaPath: requiredString }, { _id: false, strict: "throw" }) },
  productSections: { default: () => ({ bestSellers: { body: "Enduring favourites for every day.", eyebrow: "Most loved", heading: "Best sellers." }, featured: { body: "A house selection chosen for balance and character.", eyebrow: "The edit", heading: "Featured pieces." }, newArrivals: { body: "Fresh forms newly added to the atelier.", eyebrow: "Just arrived", heading: "New arrivals." } }), type: new Schema({ bestSellers: { required: true, type: storefrontSectionSchema }, featured: { required: true, type: storefrontSectionSchema }, newArrivals: { required: true, type: storefrontSectionSchema } }, { _id: false, strict: "throw" }) },
  trustItems: { default: () => [{ body: "Details presented with clarity and care.", title: "Considered craft" }, { body: "A reassuring journey from order to arrival.", title: "Attentive delivery" }, { body: "Direct support when guidance helps.", title: "Personal service" }], type: [new Schema({ body: requiredString, title: requiredString }, { _id: false, strict: "throw" })] },
}, { _id: false, strict: "throw" });

export const brandSchema = new Schema(
  {
    brandKey: { ...requiredString, lowercase: true },
    contact: { required: true, type: contactSchema },
    content: { default: () => ({}), type: storefrontContentSchema },
    currency: { default: "INR", enum: ["INR"], type: String },
    deletedAt: { default: null, type: Date },
    faviconUrl: { default: null, trim: true, type: String },
    features: { default: () => ({}), type: featureFlagsSchema },
    legalName: { default: null, trim: true, type: String },
    locale: { default: "en-IN", enum: ["en-IN"], type: String },
    logoUrl: { default: null, trim: true, type: String },
    name: requiredString,
    reportRecipients: { default: () => [], type: [String] },
    seo: { default: null, type: seoSchema },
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
