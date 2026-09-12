import type {
  ProductCategory,
  ProductListQuery,
} from "@jewellery/contracts";
import type { FilterQuery, PipelineStage } from "mongoose";
import mongoose, { Types } from "mongoose";

import {
  CollectionModel,
  InventoryItemModel,
  type Product,
  ProductModel,
} from "../models/index.js";
import { calculateAvailableStock } from "../models/inventory.js";

export type PublicCollectionRecord = Readonly<{
  collectionId: string;
  description: string;
  heroImageUrl?: string;
  isFeatured: boolean;
  name: string;
  productCount: number;
  seo: Readonly<{
    description?: string;
    title?: string;
  }>;
  slug: string;
}>;

export type PublicProductVariantRecord = Readonly<{
  colour: string;
  compareAtPricePaise?: number;
  finish: string;
  inStock: boolean;
  material: string;
  pricePaise: number;
  size?: string;
  title: string;
  variantId: string;
}>;

export type PublicProductRecord = Readonly<{
  badges: readonly string[];
  category: ProductCategory;
  collectionIds: readonly string[];
  description: string;
  isFeatured: boolean;
  media: readonly Readonly<{
    alt: string;
    sortOrder: number;
    url: string;
  }>[];
  name: string;
  productId: string;
  publishedAt: Date;
  seo: Readonly<{
    description?: string;
    title?: string;
  }>;
  shortDescription: string;
  slug: string;
  tags: readonly string[];
  variants: readonly PublicProductVariantRecord[];
}>;

export type PublicProductListRepositoryInput = Readonly<{
  brandId: string;
  collectionId?: string;
  query: ProductListQuery;
  searchProductIds?: readonly string[];
}>;

export type PublicProductListRepositoryResult = Readonly<{
  facets: CatalogueFacetRecord;
  items: readonly PublicProductRecord[];
  totalItems: number;
}>;

export type CatalogueFacetRecord = Readonly<{
  categories: readonly ProductCategory[];
  colours: readonly string[];
  materials: readonly string[];
  priceRange: Readonly<{
    maxPricePaise: number;
    minPricePaise: number;
  }> | null;
}>;

export interface PublicCatalogueRepositoryPort {
  findCollectionBySlug(
    brandId: string,
    slug: string,
  ): Promise<PublicCollectionRecord | null>;
  findCollectionsByIds(
    brandId: string,
    collectionIds: readonly string[],
  ): Promise<readonly PublicCollectionRecord[]>;
  findProductBySlug(
    brandId: string,
    slug: string,
  ): Promise<PublicProductRecord | null>;
  listCollections(brandId: string): Promise<readonly PublicCollectionRecord[]>;
  listProducts(
    input: PublicProductListRepositoryInput,
  ): Promise<PublicProductListRepositoryResult>;
}

type ProductAggregateRecord = Readonly<{
  _id: Types.ObjectId;
  badges: string[];
  category: ProductCategory;
  collectionIds: Types.ObjectId[];
  description: string;
  isFeatured: boolean;
  media: Array<{
    alt: string;
    sortOrder: number;
    url: string;
  }>;
  name: string;
  publishedAt: Date;
  seo: {
    description?: string | null;
    title?: string | null;
  };
  shortDescription: string;
  slug: string;
  tags: string[];
  variants: Array<{
    _id: Types.ObjectId;
    colour: string;
    compareAtPricePaise?: number | null;
    finish: string;
    inventoryItemId: Types.ObjectId;
    isActive: boolean;
    material: string;
    pricePaise: number;
    size?: string | null;
    title: string;
  }>;
}>;

type FacetAggregationRecord = Readonly<{
  categories: Array<{ _id: ProductCategory }>;
  colours: Array<{ _id: string }>;
  materials: Array<{ _id: string }>;
  priceRange: Array<{
    _id: null;
    maxPricePaise: number;
    minPricePaise: number;
  }>;
}>;

const publishedProductFilter = (brandId: Types.ObjectId, now: Date) => ({
  brandId,
  deletedAt: null,
  publishedAt: mongoose.trusted({ $lte: now, $ne: null }),
  status: "published" as const,
});

function optionalText(value: string | null | undefined) {
  return value === null || value === undefined ? {} : { value };
}

function mapSeo(seo: {
  description?: string | null;
  title?: string | null;
}): PublicCollectionRecord["seo"] {
  const description = optionalText(seo.description);
  const title = optionalText(seo.title);

  return {
    ...(description.value === undefined
      ? {}
      : { description: description.value }),
    ...(title.value === undefined ? {} : { title: title.value }),
  };
}

export class PublicCatalogueRepository
  implements PublicCatalogueRepositoryPort
{
  private readonly now: () => Date;

  public constructor(now: () => Date = () => new Date()) {
    this.now = now;
  }

  public async listCollections(
    brandId: string,
  ): Promise<readonly PublicCollectionRecord[]> {
    const objectBrandId = new Types.ObjectId(brandId);
    const now = this.now();
    const [collections, productCounts] = await Promise.all([
      CollectionModel.find({
        brandId: objectBrandId,
        deletedAt: null,
        publishedAt: mongoose.trusted({ $lte: now, $ne: null }),
      })
        .sort({ sortOrder: 1, name: 1 })
        .lean()
        .exec(),
      ProductModel.aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: publishedProductFilter(objectBrandId, now) },
        { $unwind: "$collectionIds" },
        { $group: { _id: "$collectionIds", count: { $sum: 1 } } },
      ]).exec(),
    ]);
    const countByCollection = new Map(
      productCounts.map((entry) => [entry._id.toString(), entry.count]),
    );

    return collections.map((collection) => ({
      collectionId: collection._id.toString(),
      description: collection.description,
      isFeatured: collection.isFeatured,
      name: collection.name,
      productCount: countByCollection.get(collection._id.toString()) ?? 0,
      seo: mapSeo(collection.seo),
      slug: collection.slug,
      ...(collection.heroImageUrl === null ||
      collection.heroImageUrl === undefined
        ? {}
        : { heroImageUrl: collection.heroImageUrl }),
    }));
  }

  public async findCollectionBySlug(
    brandId: string,
    slug: string,
  ): Promise<PublicCollectionRecord | null> {
    const collections = await this.listCollections(brandId);

    return collections.find((collection) => collection.slug === slug) ?? null;
  }

  public async findCollectionsByIds(
    brandId: string,
    collectionIds: readonly string[],
  ): Promise<readonly PublicCollectionRecord[]> {
    const requestedIds = new Set(collectionIds);
    const collections = await this.listCollections(brandId);

    return collections.filter((collection) =>
      requestedIds.has(collection.collectionId),
    );
  }

  public async listProducts(
    input: PublicProductListRepositoryInput,
  ): Promise<PublicProductListRepositoryResult> {
    const objectBrandId = new Types.ObjectId(input.brandId);
    const now = this.now();
    const facetsPromise = this.getFacets(objectBrandId, now);
    const match = await this.buildProductFilter(objectBrandId, now, input);

    if (match === null) {
      return { facets: await facetsPromise, items: [], totalItems: 0 };
    }

    const skip = (input.query.page - 1) * input.query.pageSize;
    const pipeline: PipelineStage[] = [
      { $match: match },
      {
        $set: {
          _catalogueMinPrice: {
            $min: {
              $map: {
                as: "variant",
                in: "$$variant.pricePaise",
                input: {
                  $filter: {
                    as: "variant",
                    cond: { $eq: ["$$variant.isActive", true] },
                    input: "$variants",
                  },
                },
              },
            },
          },
        },
      },
    ];

    if (
      input.query.sort === "relevance" &&
      input.searchProductIds !== undefined
    ) {
      pipeline.push({
        $set: {
          _searchRank: {
            $indexOfArray: [
              input.searchProductIds.map((id) => new Types.ObjectId(id)),
              "$_id",
            ],
          },
        },
      });
    }

    pipeline.push(
      { $sort: this.getSort(input.query.sort, input.searchProductIds) },
      { $skip: skip },
      { $limit: input.query.pageSize },
    );

    const [products, totalItems, facets] = await Promise.all([
      ProductModel.aggregate<ProductAggregateRecord>(pipeline)
        .collation({ locale: "en", strength: 1 })
        .exec(),
      ProductModel.countDocuments(match).exec(),
      facetsPromise,
    ]);
    const availability = await this.getAvailability(products, objectBrandId);

    return {
      facets,
      items: products.map((product) => this.mapProduct(product, availability)),
      totalItems,
    };
  }

  public async findProductBySlug(
    brandId: string,
    slug: string,
  ): Promise<PublicProductRecord | null> {
    const objectBrandId = new Types.ObjectId(brandId);
    const product = await ProductModel.findOne({
      ...publishedProductFilter(objectBrandId, this.now()),
      slug,
      variants: mongoose.trusted({ $elemMatch: { isActive: true } }),
    })
      .lean<ProductAggregateRecord>()
      .exec();

    if (product === null) {
      return null;
    }

    const availability = await this.getAvailability([product], objectBrandId);
    return this.mapProduct(product, availability);
  }

  private async buildProductFilter(
    brandId: Types.ObjectId,
    now: Date,
    input: PublicProductListRepositoryInput,
  ): Promise<FilterQuery<Product> | null> {
    const variantFilter: Record<string, unknown> = { isActive: true };

    if (input.query.material !== undefined) {
      variantFilter.material = input.query.material;
    }

    if (input.query.colour !== undefined) {
      variantFilter.colour = input.query.colour;
    }

    if (
      input.query.minPricePaise !== undefined ||
      input.query.maxPricePaise !== undefined
    ) {
      variantFilter.pricePaise = {
        ...(input.query.maxPricePaise === undefined
          ? {}
          : { $lte: input.query.maxPricePaise }),
        ...(input.query.minPricePaise === undefined
          ? {}
          : { $gte: input.query.minPricePaise }),
      };
    }

    if (input.query.inStock !== undefined) {
      const inventoryIds = await this.findInventoryIdsByAvailability(
        brandId,
        input.query.inStock,
      );

      if (inventoryIds.length === 0) {
        return null;
      }

      variantFilter.inventoryItemId = { $in: inventoryIds };
    }

    return {
      ...publishedProductFilter(brandId, now),
      variants: mongoose.trusted({ $elemMatch: variantFilter }),
      ...(input.collectionId === undefined
        ? {}
        : { collectionIds: new Types.ObjectId(input.collectionId) }),
      ...(input.query.badge === undefined
        ? {}
        : { badges: input.query.badge }),
      ...(input.query.category === undefined
        ? {}
        : { category: input.query.category }),
      ...(input.query.featured === undefined
        ? {}
        : { isFeatured: input.query.featured }),
      ...(input.query.ids === undefined
        ? {}
        : {
            _id: mongoose.trusted({
              $in: input.query.ids.map((id) => new Types.ObjectId(id)),
            }),
          }),
      ...(input.searchProductIds === undefined
        ? {}
          : {
            _id: mongoose.trusted({
              $in: input.searchProductIds.map((id) => new Types.ObjectId(id)),
            }),
          }),
    };
  }

  private async findInventoryIdsByAvailability(
    brandId: Types.ObjectId,
    inStock: boolean,
  ): Promise<readonly Types.ObjectId[]> {
    const comparison = inStock ? "$gt" : "$eq";
    const inventory = await InventoryItemModel.aggregate<{
      _id: Types.ObjectId;
    }>([
      { $match: { brandId, deletedAt: null } },
      { $match: { $expr: { [comparison]: ["$onHand", "$reserved"] } } },
      { $project: { _id: 1 } },
    ]).exec();

    return inventory.map((item) => item._id);
  }

  private async getAvailability(
    products: readonly ProductAggregateRecord[],
    brandId: Types.ObjectId,
  ): Promise<ReadonlyMap<string, boolean>> {
    const inventoryIds = products.flatMap((product) =>
      product.variants
        .filter((variant) => variant.isActive)
        .map((variant) => variant.inventoryItemId),
    );
    const inventory = await InventoryItemModel.find({
      _id: mongoose.trusted({ $in: inventoryIds }),
      brandId,
      deletedAt: null,
    })
      .select({ onHand: 1, reserved: 1 })
      .lean()
      .exec();

    return new Map(
      inventory.map((item) => [
        item._id.toString(),
        calculateAvailableStock(item) > 0,
      ]),
    );
  }

  private async getFacets(
    brandId: Types.ObjectId,
    now: Date,
  ): Promise<CatalogueFacetRecord> {
    const [result] = await ProductModel.aggregate<FacetAggregationRecord>([
      { $match: publishedProductFilter(brandId, now) },
      { $unwind: "$variants" },
      { $match: { "variants.isActive": true } },
      {
        $facet: {
          categories: [
            { $group: { _id: "$category" } },
            { $sort: { _id: 1 } },
          ],
          colours: [
            { $group: { _id: "$variants.colour" } },
            { $sort: { _id: 1 } },
          ],
          materials: [
            { $group: { _id: "$variants.material" } },
            { $sort: { _id: 1 } },
          ],
          priceRange: [
            {
              $group: {
                _id: null,
                maxPricePaise: { $max: "$variants.pricePaise" },
                minPricePaise: { $min: "$variants.pricePaise" },
              },
            },
          ],
        },
      },
    ]).exec();
    const priceRange = result?.priceRange[0];

    return {
      categories: result?.categories.map((entry) => entry._id) ?? [],
      colours: result?.colours.map((entry) => entry._id) ?? [],
      materials: result?.materials.map((entry) => entry._id) ?? [],
      priceRange:
        priceRange === undefined
          ? null
          : {
              maxPricePaise: priceRange.maxPricePaise,
              minPricePaise: priceRange.minPricePaise,
            },
    };
  }

  private getSort(
    sort: ProductListQuery["sort"],
    searchProductIds: readonly string[] | undefined,
  ): Record<string, 1 | -1> {
    if (sort === "relevance" && searchProductIds !== undefined) {
      return { _searchRank: 1, _id: 1 };
    }

    const sorts: Record<
      Exclude<ProductListQuery["sort"], "relevance">,
      Record<string, 1 | -1>
    > = {
      featured: { isFeatured: -1, publishedAt: -1, _id: 1 },
      newest: { publishedAt: -1, _id: 1 },
      "price-asc": { _catalogueMinPrice: 1, _id: 1 },
      "price-desc": { _catalogueMinPrice: -1, _id: 1 },
      "name-asc": { name: 1, _id: 1 },
    };

    return sorts[sort === "relevance" ? "featured" : sort];
  }

  private mapProduct(
    product: ProductAggregateRecord,
    availability: ReadonlyMap<string, boolean>,
  ): PublicProductRecord {
    return {
      badges: product.badges,
      category: product.category,
      collectionIds: product.collectionIds.map((id) => id.toString()),
      description: product.description,
      isFeatured: product.isFeatured,
      media: [...product.media]
        .sort((left, right) => left.sortOrder - right.sortOrder)
        .map((media) => ({
          alt: media.alt,
          sortOrder: media.sortOrder,
          url: media.url,
        })),
      name: product.name,
      productId: product._id.toString(),
      publishedAt: product.publishedAt,
      seo: mapSeo(product.seo),
      shortDescription: product.shortDescription,
      slug: product.slug,
      tags: product.tags,
      variants: product.variants
        .filter((variant) => variant.isActive)
        .map((variant) => ({
          colour: variant.colour,
          finish: variant.finish,
          inStock:
            availability.get(variant.inventoryItemId.toString()) ?? false,
          material: variant.material,
          pricePaise: variant.pricePaise,
          title: variant.title,
          variantId: variant._id.toString(),
          ...(variant.compareAtPricePaise === null ||
          variant.compareAtPricePaise === undefined
            ? {}
            : { compareAtPricePaise: variant.compareAtPricePaise }),
          ...(variant.size === null || variant.size === undefined
            ? {}
            : { size: variant.size }),
        })),
    };
  }
}
