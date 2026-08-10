import type {
  AdminInventoryExportQuery,
  AdminInventoryListQuery,
  AdminInventoryMovementListQuery,
  AdminInventoryStockStatus,
  InventoryMovementType,
} from "@jewellery/contracts";
import mongoose, { Types } from "mongoose";

import {
  AdminUserModel,
  InventoryItemModel,
  InventoryMovementModel,
  ProductModel,
} from "../models/index.js";

export type AdminInventoryItemRecord = Readonly<{
  available: number;
  inventoryItemId: string;
  lowStockThreshold: number;
  onHand: number;
  productName: string | null;
  productSlug: string | null;
  reserved: number;
  sku: string;
  stockStatus: AdminInventoryStockStatus;
  updatedAt: Date;
  variantTitle: string | null;
}>;

export type AdminInventoryMovementRecord = Readonly<{
  actorEmail: string | null;
  actorName: string | null;
  lowStockThresholdAfter: number | null;
  movementId: string;
  occurredAt: Date;
  onHandAfter: number;
  onHandDelta: number;
  reason: string | null;
  referenceId: string | null;
  referenceType: string | null;
  reservedAfter: number;
  reservedDelta: number;
  type: InventoryMovementType;
}>;

export interface AdminInventoryRepositoryPort {
  findItem(brandId: string, inventoryItemId: string): Promise<AdminInventoryItemRecord | null>;
  listItems(brandId: string, query: AdminInventoryListQuery): Promise<Readonly<{ items: readonly AdminInventoryItemRecord[]; totalItems: number }>>;
  listItemsForExport(brandId: string, query: AdminInventoryExportQuery, limit: number): Promise<readonly AdminInventoryItemRecord[]>;
  listMovements(brandId: string, inventoryItemId: string, query: AdminInventoryMovementListQuery): Promise<Readonly<{ items: readonly AdminInventoryMovementRecord[]; totalItems: number }>>;
}

type InventoryLean = Readonly<{
  _id: Types.ObjectId;
  lowStockThreshold: number;
  onHand: number;
  reserved: number;
  sku: string;
  updatedAt: Date;
}>;

type ProductLean = Readonly<{
  name: string;
  slug: string;
  variants: readonly Readonly<{
    inventoryItemId: Types.ObjectId;
    title: string;
  }>[];
}>;

type MovementLean = Readonly<{
  _id: Types.ObjectId;
  actorAdminUserId?: Types.ObjectId | null;
  lowStockThresholdAfter?: number | null;
  note?: string | null;
  occurredAt: Date;
  onHandAfter: number;
  onHandDelta: number;
  referenceId?: string | null;
  referenceType?: string | null;
  reservedAfter: number;
  reservedDelta: number;
  type: InventoryMovementType;
}>;

type AdminUserLean = Readonly<{
  _id: Types.ObjectId;
  email: string;
  name: string;
}>;

function escapedRegex(value: string): RegExp {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

function stockFilter(status: AdminInventoryStockStatus | undefined): Record<string, unknown> {
  if (status === undefined) return {};
  const available = { $subtract: ["$onHand", "$reserved"] };
  if (status === "out_of_stock") {
    return { $expr: mongoose.trusted({ $eq: [available, 0] }) };
  }
  if (status === "low_stock") {
    return {
      $expr: mongoose.trusted({
        $and: [
          { $gt: [available, 0] },
          { $lte: [available, "$lowStockThreshold"] },
        ],
      }),
    };
  }
  return {
    $expr: mongoose.trusted({ $gt: [available, "$lowStockThreshold"] }),
  };
}

function deriveStockStatus(item: InventoryLean): AdminInventoryStockStatus {
  const available = item.onHand - item.reserved;
  if (available === 0) return "out_of_stock";
  return available <= item.lowStockThreshold ? "low_stock" : "in_stock";
}

export class AdminInventoryRepository implements AdminInventoryRepositoryPort {
  public async listItems(brandId: string, query: AdminInventoryListQuery) {
    const filter = await this.itemFilter(brandId, query);
    const [items, totalItems] = await Promise.all([
      InventoryItemModel.find(filter)
        .sort({ sku: 1, _id: 1 })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .select("_id lowStockThreshold onHand reserved sku updatedAt")
        .lean<InventoryLean[]>()
        .exec(),
      InventoryItemModel.countDocuments(filter),
    ]);
    return { items: await this.enrichItems(brandId, items), totalItems };
  }

  public async listItemsForExport(
    brandId: string,
    query: AdminInventoryExportQuery,
    limit: number,
  ) {
    const filter = await this.itemFilter(brandId, query);
    const items = await InventoryItemModel.find(filter)
      .sort({ sku: 1, _id: 1 })
      .limit(limit)
      .select("_id lowStockThreshold onHand reserved sku updatedAt")
      .lean<InventoryLean[]>()
      .exec();
    return this.enrichItems(brandId, items);
  }

  public async findItem(brandId: string, inventoryItemId: string) {
    const item = await InventoryItemModel.findOne({
      _id: new Types.ObjectId(inventoryItemId),
      brandId: new Types.ObjectId(brandId),
      deletedAt: null,
    })
      .select("_id lowStockThreshold onHand reserved sku updatedAt")
      .lean<InventoryLean>()
      .exec();
    if (item === null) return null;
    return (await this.enrichItems(brandId, [item]))[0] ?? null;
  }

  public async listMovements(
    brandId: string,
    inventoryItemId: string,
    query: AdminInventoryMovementListQuery,
  ) {
    const filter = {
      brandId: new Types.ObjectId(brandId),
      inventoryItemId: new Types.ObjectId(inventoryItemId),
      ...(query.type === undefined ? {} : { type: query.type }),
    };
    const [movements, totalItems] = await Promise.all([
      InventoryMovementModel.find(filter)
        .sort({ occurredAt: -1, _id: -1 })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean<MovementLean[]>()
        .exec(),
      InventoryMovementModel.countDocuments(filter),
    ]);
    const actorIds = [...new Set(movements.flatMap((movement) =>
      movement.actorAdminUserId === null || movement.actorAdminUserId === undefined
        ? []
        : [movement.actorAdminUserId.toString()],
    ))];
    const actors = actorIds.length === 0
      ? []
      : await AdminUserModel.find({
          _id: mongoose.trusted({ $in: actorIds.map((id) => new Types.ObjectId(id)) }),
          brandId: new Types.ObjectId(brandId),
        })
          .select("_id email name")
          .lean<AdminUserLean[]>()
          .exec();
    const actorById = new Map(actors.map((actor) => [actor._id.toString(), actor]));
    return {
      items: movements.map((movement) => {
        const actor = movement.actorAdminUserId === null || movement.actorAdminUserId === undefined
          ? undefined
          : actorById.get(movement.actorAdminUserId.toString());
        return {
          actorEmail: actor?.email ?? null,
          actorName: actor?.name ?? null,
          lowStockThresholdAfter: movement.lowStockThresholdAfter ?? null,
          movementId: movement._id.toString(),
          occurredAt: movement.occurredAt,
          onHandAfter: movement.onHandAfter,
          onHandDelta: movement.onHandDelta,
          reason: movement.note ?? null,
          referenceId: movement.referenceId ?? null,
          referenceType: movement.referenceType ?? null,
          reservedAfter: movement.reservedAfter,
          reservedDelta: movement.reservedDelta,
          type: movement.type,
        };
      }),
      totalItems,
    };
  }

  private async itemFilter(
    brandId: string,
    query: AdminInventoryExportQuery | AdminInventoryListQuery,
  ): Promise<Record<string, unknown>> {
    const searchInventoryIds = query.q === undefined
      ? []
      : await this.searchProductInventoryIds(brandId, query.q);
    return {
      brandId: new Types.ObjectId(brandId),
      deletedAt: null,
      ...stockFilter(query.stockStatus),
      ...(query.q === undefined
        ? {}
        : {
            $or: [
              { sku: escapedRegex(query.q) },
              { _id: mongoose.trusted({ $in: searchInventoryIds }) },
            ],
          }),
    };
  }

  private async searchProductInventoryIds(brandId: string, query: string) {
    const expression = escapedRegex(query);
    const products = await ProductModel.find({
      brandId: new Types.ObjectId(brandId),
      $or: [
        { name: expression },
        { slug: expression },
        { "variants.sku": expression },
        { "variants.title": expression },
      ],
    })
      .select("variants.inventoryItemId")
      .lean<Array<{ variants: Array<{ inventoryItemId: Types.ObjectId }> }>>()
      .exec();
    return products.flatMap((product) =>
      product.variants.map((variant) => variant.inventoryItemId),
    );
  }

  private async enrichItems(
    brandId: string,
    items: readonly InventoryLean[],
  ): Promise<AdminInventoryItemRecord[]> {
    const ids = items.map((item) => item._id);
    const products = ids.length === 0
      ? []
      : await ProductModel.find({
          brandId: new Types.ObjectId(brandId),
          "variants.inventoryItemId": mongoose.trusted({ $in: ids }),
        })
          .select("name slug variants.inventoryItemId variants.title")
          .lean<ProductLean[]>()
          .exec();
    const productByInventoryId = new Map<
      string,
      Readonly<{ name: string; slug: string; variantTitle: string }>
    >();
    for (const product of products) {
      for (const variant of product.variants) {
        if (ids.some((id) => id.equals(variant.inventoryItemId))) {
          productByInventoryId.set(variant.inventoryItemId.toString(), {
            name: product.name,
            slug: product.slug,
            variantTitle: variant.title,
          });
        }
      }
    }
    return items.map((item) => {
      const product = productByInventoryId.get(item._id.toString());
      return {
        available: item.onHand - item.reserved,
        inventoryItemId: item._id.toString(),
        lowStockThreshold: item.lowStockThreshold,
        onHand: item.onHand,
        productName: product?.name ?? null,
        productSlug: product?.slug ?? null,
        reserved: item.reserved,
        sku: item.sku,
        stockStatus: deriveStockStatus(item),
        updatedAt: item.updatedAt,
        variantTitle: product?.variantTitle ?? null,
      };
    });
  }
}
