import { PRODUCT_STATUSES } from "@jewellery/contracts";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import {
  baseSchemaOptions,
  nonNegativeIntegerField,
  optionalSafeIntegerValidator,
  requiredString,
} from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

const productMediaSchema = new Schema(
  {
    alt: requiredString,
    sortOrder: { default: 0, min: 0, type: Number },
    url: requiredString,
  },
  { _id: false, strict: "throw" },
);

const productSeoSchema = new Schema(
  {
    description: { default: null, trim: true, type: String },
    title: { default: null, trim: true, type: String },
  },
  { _id: false, strict: "throw" },
);

export const productVariantSchema = new Schema(
  {
    colour: requiredString,
    compareAtPricePaise: {
      default: null,
      max: Number.MAX_SAFE_INTEGER,
      min: 0,
      type: Number,
      validate: optionalSafeIntegerValidator,
    },
    finish: requiredString,
    inventoryItemId: {
      ref: "InventoryItem",
      required: true,
      type: Schema.Types.ObjectId,
    },
    isActive: { default: true, type: Boolean },
    material: requiredString,
    pricePaise: nonNegativeIntegerField(),
    size: { default: null, trim: true, type: String },
    sku: { ...requiredString, uppercase: true },
    title: requiredString,
    weightGrams: { min: 0, required: true, type: Number },
  },
  { strict: "throw", versionKey: false },
);

export const productSchema = new Schema(
  {
    badges: { default: () => [], type: [String] },
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    category: {
      enum: ["bracelets", "earrings", "necklaces", "rings"],
      required: true,
      type: String,
    },
    collectionIds: {
      default: () => [],
      ref: "Collection",
      type: [Schema.Types.ObjectId],
    },
    deletedAt: { default: null, type: Date },
    description: requiredString,
    isFeatured: { default: false, type: Boolean },
    media: { required: true, type: [productMediaSchema] },
    name: requiredString,
    publishedAt: { default: null, type: Date },
    seo: { default: () => ({}), type: productSeoSchema },
    shortDescription: requiredString,
    slug: { ...requiredString, lowercase: true },
    status: { default: "draft", enum: PRODUCT_STATUSES, type: String },
    tags: { default: () => [], type: [String] },
    variants: { required: true, type: [productVariantSchema] },
  },
  baseSchemaOptions,
);

productSchema.pre("validate", function validateVariants() {
  const skus = this.variants.map((variant) => variant.sku);
  const inventoryIds = this.variants.map((variant) =>
    variant.inventoryItemId.toString(),
  );

  if (new Set(skus).size !== skus.length) {
    this.invalidate("variants", "Variant SKUs must be unique within a product.");
  }

  if (new Set(inventoryIds).size !== inventoryIds.length) {
    this.invalidate(
      "variants",
      "Each product variant must reference a separate inventory item.",
    );
  }

  for (const variant of this.variants) {
    if (
      variant.compareAtPricePaise !== undefined &&
      variant.compareAtPricePaise !== null &&
      variant.compareAtPricePaise < variant.pricePaise
    ) {
      this.invalidate(
        "variants",
        `Compare-at price for SKU ${variant.sku} cannot be below its price.`,
      );
    }
  }
});

productSchema.index(
  { brandId: 1, slug: 1 },
  { name: "product_brand_slug_unique", unique: true },
);
productSchema.index(
  { brandId: 1, "variants.sku": 1 },
  { name: "product_variant_sku_unique", unique: true },
);
productSchema.index(
  { "variants.inventoryItemId": 1 },
  { name: "product_variant_inventory_unique", unique: true },
);
productSchema.index(
  { brandId: 1, collectionIds: 1, status: 1 },
  { name: "product_collection_status" },
);
productSchema.index(
  { brandId: 1, deletedAt: 1, status: 1, publishedAt: -1 },
  { name: "product_public_catalogue" },
);
productSchema.index(
  { brandId: 1, status: 1, category: 1, publishedAt: -1 },
  { name: "product_public_category" },
);
productSchema.index(
  { name: "text", description: "text", tags: "text" },
  { name: "product_catalogue_text" },
);

export type Product = InferSchemaType<typeof productSchema>;
export type ProductVariant = InferSchemaType<typeof productVariantSchema>;
export const ProductModel =
  (models.Product as Model<Product> | undefined) ??
  model<Product>("Product", productSchema);
