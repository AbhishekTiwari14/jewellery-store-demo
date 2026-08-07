import mongoose, { type InferSchemaType, type Model } from "mongoose";

import {
  baseSchemaOptions,
  nonNegativeIntegerField,
  requiredString,
  signedIntegerField,
} from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

export const INVENTORY_MOVEMENT_TYPES = [
  "purchase",
  "sale",
  "reservation",
  "reservation_released",
  "return",
  "damage",
  "manual_adjustment",
] as const;

export function calculateAvailableStock(stock: {
  onHand: number;
  reserved: number;
}): number {
  return stock.onHand - stock.reserved;
}

export const inventoryItemSchema = new Schema(
  {
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    deletedAt: { default: null, type: Date },
    lowStockThreshold: nonNegativeIntegerField(),
    onHand: nonNegativeIntegerField(),
    reserved: nonNegativeIntegerField(),
    sku: { ...requiredString, uppercase: true },
  },
  {
    ...baseSchemaOptions,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

inventoryItemSchema.pre("validate", function validateInventoryBalance() {
  if (this.reserved > this.onHand) {
    this.invalidate("reserved", "Reserved stock cannot exceed on-hand stock.");
  }
});

inventoryItemSchema.virtual("available").get(function getAvailableStock() {
  return calculateAvailableStock(this);
});

inventoryItemSchema.index(
  { brandId: 1, sku: 1 },
  { name: "inventory_brand_sku_unique", unique: true },
);
inventoryItemSchema.index(
  { brandId: 1, onHand: 1, reserved: 1, lowStockThreshold: 1 },
  { name: "inventory_stock_monitoring" },
);

export const inventoryMovementSchema = new Schema(
  {
    actorAdminUserId: {
      default: null,
      immutable: true,
      ref: "AdminUser",
      type: Schema.Types.ObjectId,
    },
    brandId: {
      immutable: true,
      ref: "Brand",
      required: true,
      type: Schema.Types.ObjectId,
    },
    inventoryItemId: {
      immutable: true,
      ref: "InventoryItem",
      required: true,
      type: Schema.Types.ObjectId,
    },
    note: { default: null, immutable: true, trim: true, type: String },
    occurredAt: { default: Date.now, immutable: true, required: true, type: Date },
    onHandAfter: { ...nonNegativeIntegerField(), immutable: true },
    onHandDelta: { ...signedIntegerField(), immutable: true },
    referenceId: { default: null, immutable: true, trim: true, type: String },
    referenceType: {
      default: null,
      enum: ["order", "purchase", "seed", "manual", null],
      immutable: true,
      type: String,
    },
    reservedAfter: { ...nonNegativeIntegerField(), immutable: true },
    reservedDelta: { ...signedIntegerField(), immutable: true },
    sourceKey: { immutable: true, required: true, trim: true, type: String },
    type: {
      enum: INVENTORY_MOVEMENT_TYPES,
      immutable: true,
      required: true,
      type: String,
    },
  },
  {
    strict: "throw",
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  },
);

inventoryMovementSchema.pre("validate", function validateMovement() {
  if (this.onHandDelta === 0 && this.reservedDelta === 0) {
    this.invalidate(
      "onHandDelta",
      "An inventory movement must change on-hand or reserved stock.",
    );
  }

  if (this.reservedAfter > this.onHandAfter) {
    this.invalidate(
      "reservedAfter",
      "Movement balances cannot leave reserved above on-hand stock.",
    );
  }
});

inventoryMovementSchema.pre("save", function preventMovementMutation() {
  if (!this.isNew) {
    throw new Error("Inventory movements are immutable ledger records.");
  }
});

inventoryMovementSchema.pre(
  [
    "deleteMany",
    "deleteOne",
    "findOneAndDelete",
    "findOneAndReplace",
    "findOneAndUpdate",
    "replaceOne",
    "updateMany",
    "updateOne",
  ],
  function preventMovementQueryMutation() {
    throw new Error("Inventory movements are immutable ledger records.");
  },
);

inventoryMovementSchema.index(
  { brandId: 1, sourceKey: 1 },
  { name: "inventory_movement_source_unique", unique: true },
);
inventoryMovementSchema.index(
  { inventoryItemId: 1, occurredAt: -1 },
  { name: "inventory_movement_item_history" },
);
inventoryMovementSchema.index(
  { brandId: 1, type: 1, occurredAt: -1 },
  { name: "inventory_movement_type_history" },
);

export type InventoryItem = InferSchemaType<typeof inventoryItemSchema>;
export type InventoryMovement = InferSchemaType<typeof inventoryMovementSchema>;
export const InventoryItemModel =
  (models.InventoryItem as Model<InventoryItem> | undefined) ??
  model<InventoryItem>("InventoryItem", inventoryItemSchema);
export const InventoryMovementModel =
  (models.InventoryMovement as Model<InventoryMovement> | undefined) ??
  model<InventoryMovement>("InventoryMovement", inventoryMovementSchema);
