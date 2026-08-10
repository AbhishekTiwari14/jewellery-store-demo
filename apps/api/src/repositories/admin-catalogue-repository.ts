import type {
  AdminCatalogueAuditEntry,
  AdminCatalogueListQuery,
  AdminCollectionInput,
  AdminProductInput,
  ProductStatus,
} from "@jewellery/contracts";
import mongoose, { Types, type ClientSession } from "mongoose";

import {
  AdminCatalogueAuditModel,
  CollectionModel,
  InventoryItemModel,
  ProductModel,
} from "../models/index.js";

export type AdminCatalogueActor = Readonly<{
  adminUserId: string;
  brandId: string;
  name: string;
}>;

export type AdminCollectionRecord = Readonly<{
  _id: Types.ObjectId;
  deletedAt?: Date | null;
  description: string;
  heroImageUrl?: string | null;
  isFeatured: boolean;
  name: string;
  productCount?: number;
  publishedAt?: Date | null;
  seo: Readonly<{ description?: string | null; title?: string | null }>;
  slug: string;
  sortOrder: number;
  updatedAt: Date;
}>;

export type AdminProductRecord = Readonly<{
  _id: Types.ObjectId;
  badges: string[];
  category: "bracelets" | "earrings" | "necklaces" | "rings";
  collectionIds: Types.ObjectId[];
  description: string;
  isFeatured: boolean;
  media: Array<Readonly<{ alt: string; sortOrder: number; url: string }>>;
  name: string;
  publishedAt?: Date | null;
  seo: Readonly<{ description?: string | null; title?: string | null }>;
  shortDescription: string;
  slug: string;
  status: ProductStatus;
  tags: string[];
  updatedAt: Date;
  variants: Array<
    Readonly<{
      _id: Types.ObjectId;
      colour: string;
      compareAtPricePaise?: number | null;
      finish: string;
      inventoryItemId: Types.ObjectId;
      isActive: boolean;
      material: string;
      pricePaise: number;
      size?: string | null;
      sku: string;
      title: string;
      weightGrams: number;
    }>
  >;
}>;

type AuditInput = Readonly<{
  action: "created" | "duplicated" | "lifecycle_changed" | "updated";
  actor: AdminCatalogueActor;
  changeSummary: readonly string[];
  entityId: string | Types.ObjectId;
  entityType: "collection" | "product";
  fromStatus?: ProductStatus;
  sourceEntityId?: string | Types.ObjectId;
  toStatus?: ProductStatus;
}>;

export interface AdminCatalogueRepositoryPort {
  appendAudit(input: AuditInput, session?: ClientSession): Promise<void>;
  collectionSlugExists(brandId: string, slug: string, excludeId?: string): Promise<boolean>;
  createCollection(input: AdminCollectionInput, actor: AdminCatalogueActor): Promise<AdminCollectionRecord>;
  createProduct(input: AdminProductInput, actor: AdminCatalogueActor): Promise<AdminProductRecord>;
  findCollection(brandId: string, entityId: string): Promise<AdminCollectionRecord | null>;
  findProduct(brandId: string, entityId: string): Promise<AdminProductRecord | null>;
  listAudit(brandId: string, entityType: "collection" | "product", entityId: string): Promise<readonly AdminCatalogueAuditEntry[]>;
  listCollectionOptions(brandId: string): Promise<readonly AdminCollectionRecord[]>;
  listCollections(brandId: string, query: AdminCatalogueListQuery): Promise<Readonly<{ items: readonly AdminCollectionRecord[]; totalItems: number }>>;
  listProducts(brandId: string, query: AdminCatalogueListQuery): Promise<Readonly<{ items: readonly AdminProductRecord[]; totalItems: number }>>;
  productSlugExists(brandId: string, slug: string, excludeId?: string): Promise<boolean>;
  skuExists(brandId: string, sku: string, excludeProductId?: string): Promise<boolean>;
  updateCollection(entityId: string, input: AdminCollectionInput, actor: AdminCatalogueActor, changeSummary: readonly string[]): Promise<AdminCollectionRecord | null>;
  updateCollectionLifecycle(entityId: string, targetStatus: ProductStatus, actor: AdminCatalogueActor, fromStatus: ProductStatus, now: Date): Promise<AdminCollectionRecord | null>;
  updateProduct(entityId: string, input: AdminProductInput, actor: AdminCatalogueActor, changeSummary: readonly string[]): Promise<AdminProductRecord | null>;
  updateProductLifecycle(entityId: string, targetStatus: ProductStatus, actor: AdminCatalogueActor, fromStatus: ProductStatus, now: Date): Promise<AdminProductRecord | null>;
}

function escapedRegex(value: string): RegExp {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

function collectionStatusFilter(status: ProductStatus | undefined): Record<string, unknown> {
  if (status === "archived") return { deletedAt: mongoose.trusted({ $ne: null }) };
  if (status === "published") {
    return {
      deletedAt: null,
      publishedAt: mongoose.trusted({ $ne: null }),
    };
  }
  if (status === "draft") return { deletedAt: null, publishedAt: null };
  return {};
}

function productDocumentInput(
  input: AdminProductInput,
  variants: readonly Readonly<{
    _id: Types.ObjectId;
    inventoryItemId: Types.ObjectId;
    variant: AdminProductInput["variants"][number];
  }>[],
) {
  return {
    badges: input.badges,
    category: input.category,
    collectionIds: input.collectionIds.map((id) => new Types.ObjectId(id)),
    description: input.description,
    isFeatured: input.isFeatured,
    media: input.media.map((media, sortOrder) => ({ ...media, sortOrder })),
    name: input.name,
    seo: input.seo,
    shortDescription: input.shortDescription,
    slug: input.slug,
    tags: input.tags,
    variants: variants.map(({ _id, inventoryItemId, variant }) => ({
      _id,
      colour: variant.colour,
      finish: variant.finish,
      inventoryItemId,
      isActive: variant.isActive,
      material: variant.material,
      pricePaise: variant.pricePaise,
      sku: variant.sku,
      title: variant.title,
      weightGrams: variant.weightGrams,
      ...(variant.compareAtPricePaise === undefined
        ? {}
        : { compareAtPricePaise: variant.compareAtPricePaise }),
      ...(variant.size === undefined ? {} : { size: variant.size }),
    })),
  };
}

export class AdminCatalogueRepository implements AdminCatalogueRepositoryPort {
  public async listProducts(brandId: string, query: AdminCatalogueListQuery) {
    const filter = {
      brandId: new Types.ObjectId(brandId),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.q === undefined
        ? {}
        : {
            $or: [
              { name: escapedRegex(query.q) },
              { slug: escapedRegex(query.q) },
              { "variants.sku": escapedRegex(query.q) },
            ],
          }),
    };
    const [items, totalItems] = await Promise.all([
      ProductModel.find(filter)
        .sort({ updatedAt: -1, _id: -1 })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean<AdminProductRecord[]>()
        .exec(),
      ProductModel.countDocuments(filter),
    ]);
    return { items, totalItems };
  }

  public async listCollections(brandId: string, query: AdminCatalogueListQuery) {
    const filter = {
      brandId: new Types.ObjectId(brandId),
      ...collectionStatusFilter(query.status),
      ...(query.q === undefined
        ? {}
        : { $or: [{ name: escapedRegex(query.q) }, { slug: escapedRegex(query.q) }] }),
    };
    const [items, totalItems] = await Promise.all([
      CollectionModel.find(filter)
        .sort({ updatedAt: -1, _id: -1 })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean<AdminCollectionRecord[]>()
        .exec(),
      CollectionModel.countDocuments(filter),
    ]);
    const productCounts = await ProductModel.aggregate<{
      _id: Types.ObjectId;
      count: number;
    }>([
      {
        $match: {
          brandId: new Types.ObjectId(brandId),
          collectionIds: { $in: items.map((item) => item._id) },
        },
      },
      { $unwind: "$collectionIds" },
      { $group: { _id: "$collectionIds", count: { $sum: 1 } } },
    ]).exec();
    const countMap = new Map(
      productCounts.map((entry) => [entry._id.toString(), entry.count]),
    );
    return {
      items: items.map((item) => ({
        ...item,
        productCount: countMap.get(item._id.toString()) ?? 0,
      })),
      totalItems,
    };
  }

  public async listCollectionOptions(brandId: string) {
    return CollectionModel.find({ brandId: new Types.ObjectId(brandId) })
      .sort({ name: 1 })
      .lean<AdminCollectionRecord[]>()
      .exec();
  }

  public async findProduct(brandId: string, entityId: string) {
    return ProductModel.findOne({
      _id: new Types.ObjectId(entityId),
      brandId: new Types.ObjectId(brandId),
    })
      .lean<AdminProductRecord>()
      .exec();
  }

  public async findCollection(brandId: string, entityId: string) {
    return CollectionModel.findOne({
      _id: new Types.ObjectId(entityId),
      brandId: new Types.ObjectId(brandId),
    })
      .lean<AdminCollectionRecord>()
      .exec();
  }

  public async productSlugExists(brandId: string, slug: string, excludeId?: string) {
    return (await ProductModel.exists({
      brandId: new Types.ObjectId(brandId),
      slug,
      ...(excludeId === undefined
        ? {}
        : { _id: mongoose.trusted({ $ne: new Types.ObjectId(excludeId) }) }),
    })) !== null;
  }

  public async collectionSlugExists(brandId: string, slug: string, excludeId?: string) {
    return (await CollectionModel.exists({
      brandId: new Types.ObjectId(brandId),
      slug,
      ...(excludeId === undefined
        ? {}
        : { _id: mongoose.trusted({ $ne: new Types.ObjectId(excludeId) }) }),
    })) !== null;
  }

  public async skuExists(brandId: string, sku: string, excludeProductId?: string) {
    return (await ProductModel.exists({
      brandId: new Types.ObjectId(brandId),
      "variants.sku": sku,
      ...(excludeProductId === undefined
        ? {}
        : { _id: mongoose.trusted({ $ne: new Types.ObjectId(excludeProductId) }) }),
    })) !== null;
  }

  public async createProduct(input: AdminProductInput, actor: AdminCatalogueActor) {
    const session = await mongoose.startSession();
    let createdId: Types.ObjectId | undefined;
    try {
      await session.withTransaction(async () => {
        const inventoryIds = input.variants.map(() => new Types.ObjectId());
        if (inventoryIds.length > 0) {
          await InventoryItemModel.create(
            input.variants.map((variant, index) => ({
              _id: inventoryIds[index],
              brandId: new Types.ObjectId(actor.brandId),
              lowStockThreshold: 0,
              onHand: 0,
              reserved: 0,
              sku: variant.sku,
            })),
            { session },
          );
        }
        const productId = new Types.ObjectId();
        const variants = input.variants.map((variant, index) => ({
          _id: new Types.ObjectId(),
          inventoryItemId: inventoryIds[index] as Types.ObjectId,
          variant,
        }));
        await ProductModel.create(
          [
            {
              _id: productId,
              brandId: new Types.ObjectId(actor.brandId),
              ...productDocumentInput(input, variants),
              status: "draft",
            },
          ],
          { session },
        );
        await this.appendAudit(
          {
            action: "created",
            actor,
            changeSummary: ["Product created as draft."],
            entityId: productId,
            entityType: "product",
            toStatus: "draft",
          },
          session,
        );
        createdId = productId;
      });
    } finally {
      await session.endSession();
    }
    if (createdId === undefined) throw new Error("Product transaction did not create a record.");
    const created = await this.findProduct(actor.brandId, createdId.toString());
    if (created === null) throw new Error("Created product could not be loaded.");
    return created;
  }

  public async updateProduct(
    entityId: string,
    input: AdminProductInput,
    actor: AdminCatalogueActor,
    changeSummary: readonly string[],
  ) {
    const session = await mongoose.startSession();
    let updated = false;
    try {
      await session.withTransaction(async () => {
        const product = await ProductModel.findOne({
          _id: new Types.ObjectId(entityId),
          brandId: new Types.ObjectId(actor.brandId),
        })
          .session(session)
          .exec();
        if (product === null) return;
        const existing = new Map(
          product.variants.map((variant) => [variant._id.toString(), variant]),
        );
        const variants: Array<{
          _id: Types.ObjectId;
          inventoryItemId: Types.ObjectId;
          variant: AdminProductInput["variants"][number];
        }> = [];
        for (const variant of input.variants) {
          if (variant.variantId !== undefined) {
            const previous = existing.get(variant.variantId);
            if (previous === undefined) {
              throw new Error("A submitted variant does not belong to this product.");
            }
            if (previous.sku !== variant.sku) {
              await InventoryItemModel.updateOne(
                {
                  _id: previous.inventoryItemId,
                  brandId: new Types.ObjectId(actor.brandId),
                },
                { $set: { sku: variant.sku } },
                { runValidators: true, session },
              ).exec();
            }
            variants.push({
              _id: previous._id,
              inventoryItemId: previous.inventoryItemId,
              variant,
            });
          } else {
            const inventoryItemId = new Types.ObjectId();
            await InventoryItemModel.create(
              [
                {
                  _id: inventoryItemId,
                  brandId: new Types.ObjectId(actor.brandId),
                  lowStockThreshold: 0,
                  onHand: 0,
                  reserved: 0,
                  sku: variant.sku,
                },
              ],
              { session },
            );
            variants.push({
              _id: new Types.ObjectId(),
              inventoryItemId,
              variant,
            });
          }
        }
        product.set(productDocumentInput(input, variants));
        await product.save({ session });
        await this.appendAudit(
          {
            action: "updated",
            actor,
            changeSummary,
            entityId,
            entityType: "product",
          },
          session,
        );
        updated = true;
      });
    } finally {
      await session.endSession();
    }
    return updated ? this.findProduct(actor.brandId, entityId) : null;
  }

  public async createCollection(input: AdminCollectionInput, actor: AdminCatalogueActor) {
    const collection = await CollectionModel.create({
      brandId: new Types.ObjectId(actor.brandId),
      ...input,
    });
    await this.appendAudit({
      action: "created",
      actor,
      changeSummary: ["Collection created as draft."],
      entityId: collection._id,
      entityType: "collection",
      toStatus: "draft",
    });
    const created = await this.findCollection(actor.brandId, collection._id.toString());
    if (created === null) throw new Error("Created collection could not be loaded.");
    return created;
  }

  public async updateCollection(
    entityId: string,
    input: AdminCollectionInput,
    actor: AdminCatalogueActor,
    changeSummary: readonly string[],
  ) {
    const collection = await CollectionModel.findOneAndUpdate(
      { _id: new Types.ObjectId(entityId), brandId: new Types.ObjectId(actor.brandId) },
      { $set: input },
      { new: true, runValidators: true },
    )
      .lean<AdminCollectionRecord>()
      .exec();
    if (collection !== null) {
      await this.appendAudit({
        action: "updated",
        actor,
        changeSummary,
        entityId,
        entityType: "collection",
      });
    }
    return collection;
  }

  public async updateProductLifecycle(
    entityId: string,
    targetStatus: ProductStatus,
    actor: AdminCatalogueActor,
    fromStatus: ProductStatus,
    now: Date,
  ) {
    const product = await ProductModel.findOneAndUpdate(
      { _id: new Types.ObjectId(entityId), brandId: new Types.ObjectId(actor.brandId) },
      {
        $set: {
          publishedAt: targetStatus === "published" ? now : null,
          status: targetStatus,
        },
      },
      { new: true, runValidators: true },
    )
      .lean<AdminProductRecord>()
      .exec();
    if (product !== null) {
      await this.appendAudit({
        action: "lifecycle_changed",
        actor,
        changeSummary: [`Product moved from ${fromStatus} to ${targetStatus}.`],
        entityId,
        entityType: "product",
        fromStatus,
        toStatus: targetStatus,
      });
    }
    return product;
  }

  public async updateCollectionLifecycle(
    entityId: string,
    targetStatus: ProductStatus,
    actor: AdminCatalogueActor,
    fromStatus: ProductStatus,
    now: Date,
  ) {
    const collection = await CollectionModel.findOneAndUpdate(
      { _id: new Types.ObjectId(entityId), brandId: new Types.ObjectId(actor.brandId) },
      {
        $set: {
          deletedAt: targetStatus === "archived" ? now : null,
          publishedAt: targetStatus === "published" ? now : null,
        },
      },
      { new: true, runValidators: true },
    )
      .lean<AdminCollectionRecord>()
      .exec();
    if (collection !== null) {
      await this.appendAudit({
        action: "lifecycle_changed",
        actor,
        changeSummary: [`Collection moved from ${fromStatus} to ${targetStatus}.`],
        entityId,
        entityType: "collection",
        fromStatus,
        toStatus: targetStatus,
      });
    }
    return collection;
  }

  public async appendAudit(input: AuditInput, session?: ClientSession) {
    await AdminCatalogueAuditModel.create(
      [
        {
          action: input.action,
          actorAdminUserId: new Types.ObjectId(input.actor.adminUserId),
          actorName: input.actor.name,
          brandId: new Types.ObjectId(input.actor.brandId),
          changeSummary: input.changeSummary,
          entityId: new Types.ObjectId(input.entityId),
          entityType: input.entityType,
          ...(input.fromStatus === undefined ? {} : { fromStatus: input.fromStatus }),
          ...(input.sourceEntityId === undefined
            ? {}
            : { sourceEntityId: new Types.ObjectId(input.sourceEntityId) }),
          ...(input.toStatus === undefined ? {} : { toStatus: input.toStatus }),
        },
      ],
      { session },
    );
  }

  public async listAudit(
    brandId: string,
    entityType: "collection" | "product",
    entityId: string,
  ): Promise<readonly AdminCatalogueAuditEntry[]> {
    const records = await AdminCatalogueAuditModel.find({
      brandId: new Types.ObjectId(brandId),
      entityId: new Types.ObjectId(entityId),
      entityType,
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean()
      .exec();
    return records.map((record) => ({
      action: record.action,
      actorName: record.actorName,
      auditId: record._id.toString(),
      changeSummary: record.changeSummary,
      createdAt: record.createdAt.toISOString(),
      ...(record.fromStatus === null || record.fromStatus === undefined
        ? {}
        : { fromStatus: record.fromStatus }),
      ...(record.toStatus === null || record.toStatus === undefined
        ? {}
        : { toStatus: record.toStatus }),
    }));
  }
}
