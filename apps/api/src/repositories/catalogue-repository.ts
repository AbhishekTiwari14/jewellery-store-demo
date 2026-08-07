import type { HydratedDocument, Types } from "mongoose";

import {
  CollectionModel,
  type Collection,
  InventoryItemModel,
  ProductModel,
  type Product,
} from "../models/index.js";

export type CollectionCreateInput = Readonly<{
  brandId: Types.ObjectId;
  description: string;
  heroImageUrl?: string;
  isFeatured?: boolean;
  name: string;
  publishedAt?: Date;
  seo?: Readonly<{ description?: string; title?: string }>;
  slug: string;
  sortOrder?: number;
}>;

export type ProductVariantCreateInput = Readonly<{
  _id?: Types.ObjectId;
  colour: string;
  compareAtPricePaise?: number;
  finish: string;
  inventoryItemId: Types.ObjectId;
  isActive?: boolean;
  material: string;
  pricePaise: number;
  size?: string;
  sku: string;
  title: string;
  weightGrams: number;
}>;

export type ProductCreateInput = Readonly<{
  badges?: readonly string[];
  brandId: Types.ObjectId;
  category: "bracelets" | "earrings" | "necklaces" | "rings";
  collectionIds: readonly Types.ObjectId[];
  description: string;
  isFeatured?: boolean;
  media: readonly Readonly<{ alt: string; sortOrder?: number; url: string }>[];
  name: string;
  publishedAt?: Date;
  seo?: Readonly<{ description?: string; title?: string }>;
  shortDescription: string;
  slug: string;
  status?: "archived" | "draft" | "published";
  tags?: readonly string[];
  variants: readonly ProductVariantCreateInput[];
}>;

export class CatalogueRepository {
  public async createCollection(
    input: CollectionCreateInput,
  ): Promise<HydratedDocument<Collection>> {
    return CollectionModel.create(input);
  }

  public async createProduct(
    input: ProductCreateInput,
  ): Promise<HydratedDocument<Product>> {
    const inventoryItems = await Promise.all(
      input.variants.map((variant) =>
        InventoryItemModel.findOne({
          _id: variant.inventoryItemId,
          brandId: input.brandId,
        })
          .select({ sku: 1 })
          .lean()
          .exec(),
      ),
    );
    const everyVariantHasMatchingInventory = input.variants.every(
      (variant, index) =>
        inventoryItems[index]?.sku === variant.sku.toUpperCase(),
    );

    if (!everyVariantHasMatchingInventory) {
      throw new Error(
        "Every product variant must reference a same-brand inventory item with the matching SKU.",
      );
    }

    return ProductModel.create(input);
  }
}
