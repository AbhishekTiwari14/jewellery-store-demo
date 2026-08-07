import type { HydratedDocument, Types } from "mongoose";

import {
  calculateAvailableStock,
  InventoryItemModel,
  type InventoryItem,
  InventoryMovementModel,
  type InventoryMovement,
} from "../models/index.js";

export type InventoryItemCreateInput = Readonly<{
  brandId: Types.ObjectId;
  lowStockThreshold: number;
  onHand: number;
  reserved: number;
  sku: string;
}>;

export type InventoryItemWithOpeningBalanceInput = InventoryItemCreateInput &
  Readonly<{
    note?: string;
    sourceKey: string;
  }>;

export type InventoryMovementCreateInput = Readonly<{
  actorAdminUserId?: Types.ObjectId;
  brandId: Types.ObjectId;
  inventoryItemId: Types.ObjectId;
  note?: string;
  occurredAt?: Date;
  onHandAfter: number;
  onHandDelta: number;
  referenceId?: string;
  referenceType?: "manual" | "order" | "purchase" | "seed";
  reservedAfter: number;
  reservedDelta: number;
  sourceKey: string;
  type:
    | "damage"
    | "manual_adjustment"
    | "purchase"
    | "reservation"
    | "reservation_released"
    | "return"
    | "sale";
}>;

export class InventoryRepository {
  public async createItemWithOpeningBalance(
    input: InventoryItemWithOpeningBalanceInput,
  ): Promise<HydratedDocument<InventoryItem>> {
    const { note, sourceKey, ...itemInput } = input;
    const item = await InventoryItemModel.create(itemInput);

    await this.appendMovement({
      brandId: item.brandId,
      inventoryItemId: item._id,
      ...(note === undefined ? {} : { note }),
      onHandAfter: item.onHand,
      onHandDelta: item.onHand,
      referenceId: item.sku,
      referenceType: "purchase",
      reservedAfter: 0,
      reservedDelta: 0,
      sourceKey: `${sourceKey}:purchase`,
      type: "purchase",
    });

    if (item.reserved > 0) {
      await this.appendMovement({
        brandId: item.brandId,
        inventoryItemId: item._id,
        ...(note === undefined ? {} : { note }),
        onHandAfter: item.onHand,
        onHandDelta: 0,
        referenceId: item.sku,
        referenceType: "purchase",
        reservedAfter: item.reserved,
        reservedDelta: item.reserved,
        sourceKey: `${sourceKey}:reservation`,
        type: "reservation",
      });
    }

    return item;
  }

  public async appendMovement(
    input: InventoryMovementCreateInput,
  ): Promise<HydratedDocument<InventoryMovement>> {
    return InventoryMovementModel.create(input);
  }

  public async getAvailableBySku(
    brandId: Types.ObjectId,
    sku: string,
  ): Promise<number | null> {
    const item = await InventoryItemModel.findOne({ brandId, sku })
      .select({ onHand: 1, reserved: 1 })
      .lean()
      .exec();

    return item === null ? null : calculateAvailableStock(item);
  }
}
