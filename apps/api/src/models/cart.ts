import mongoose, { type InferSchemaType, type Model } from "mongoose";

import {
  baseSchemaOptions,
  requiredString,
  safeIntegerValidator,
} from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

const cartItemSchema = new Schema(
  {
    productId: { ref: "Product", required: true, type: Schema.Types.ObjectId },
    quantity: {
      max: 99,
      min: 1,
      required: true,
      type: Number,
      validate: safeIntegerValidator,
    },
    variantId: { required: true, type: Schema.Types.ObjectId },
  },
  { _id: false, strict: "throw" },
);

export const cartSchema = new Schema(
  {
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    cartId: {
      ...requiredString,
      match: /^[A-Za-z0-9_-]{32,128}$/,
    },
    currency: { default: "INR", enum: ["INR"], type: String },
    demoSimulationId: { default: null, ref: "DemoSimulationRun", type: Schema.Types.ObjectId },
    expiresAt: { required: true, type: Date },
    items: { default: () => [], type: [cartItemSchema] },
    status: {
      default: "active",
      enum: ["active", "converted", "abandoned"],
      type: String,
    },
  },
  baseSchemaOptions,
);

cartSchema.pre("validate", function validateUniqueCartItems() {
  const variantIds = this.items.map((item) => item.variantId.toString());

  if (new Set(variantIds).size !== variantIds.length) {
    this.invalidate("items", "Cart variants must be unique.");
  }
});

cartSchema.index(
  { brandId: 1, cartId: 1 },
  { name: "cart_brand_id_unique", unique: true },
);
cartSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "cart_expiry_ttl" });
cartSchema.index(
  { brandId: 1, status: 1, updatedAt: -1 },
  { name: "cart_status_activity" },
);
cartSchema.index({ brandId: 1, demoSimulationId: 1 }, { name: "cart_demo_run", partialFilterExpression: { demoSimulationId: { $type: "objectId" } } });

export type Cart = InferSchemaType<typeof cartSchema>;
export const CartModel =
  (models.Cart as Model<Cart> | undefined) ?? model<Cart>("Cart", cartSchema);
