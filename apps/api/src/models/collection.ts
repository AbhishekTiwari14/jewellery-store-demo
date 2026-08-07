import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

const seoSchema = new Schema(
  {
    description: { default: null, trim: true, type: String },
    title: { default: null, trim: true, type: String },
  },
  { _id: false, strict: "throw" },
);

export const collectionSchema = new Schema(
  {
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    deletedAt: { default: null, type: Date },
    description: requiredString,
    heroImageUrl: { default: null, trim: true, type: String },
    isFeatured: { default: false, type: Boolean },
    name: requiredString,
    publishedAt: { default: null, type: Date },
    seo: { default: () => ({}), type: seoSchema },
    slug: { ...requiredString, lowercase: true },
    sortOrder: { default: 0, min: 0, type: Number },
  },
  baseSchemaOptions,
);

collectionSchema.index(
  { brandId: 1, slug: 1 },
  { name: "collection_brand_slug_unique", unique: true },
);
collectionSchema.index(
  { brandId: 1, isFeatured: 1, sortOrder: 1 },
  { name: "collection_featured_sort" },
);
collectionSchema.index(
  { brandId: 1, deletedAt: 1, publishedAt: 1, sortOrder: 1 },
  { name: "collection_public_catalogue" },
);

export type Collection = InferSchemaType<typeof collectionSchema>;
export const CollectionModel =
  (models.Collection as Model<Collection> | undefined) ??
  model<Collection>("Collection", collectionSchema);
