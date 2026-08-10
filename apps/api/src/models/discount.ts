import { DISCOUNT_TYPES, PRODUCT_CATEGORIES } from "@jewellery/contracts";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, nonNegativeIntegerField, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;
const restrictionSchema = new Schema({
  categories: { default: () => [], enum: PRODUCT_CATEGORIES, type: [String] },
  collectionIds: { default: () => [], ref: "Collection", type: [Schema.Types.ObjectId] },
  productIds: { default: () => [], ref: "Product", type: [Schema.Types.ObjectId] },
}, { _id: false, strict: "throw" });

export const discountSchema = new Schema({
  active: { default: true, type: Boolean }, brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
  claimedCount: nonNegativeIntegerField(), code: { ...requiredString, uppercase: true }, deletedAt: { default: null, type: Date },
  description: requiredString, discountType: { enum: DISCOUNT_TYPES, required: true, type: String },
  expiresAt: { default: null, type: Date }, fixedAmountPaise: { default: null, min: 0, type: Number },
  maximumDiscountPaise: { default: null, min: 0, type: Number }, minimumOrderPaise: nonNegativeIntegerField(), name: requiredString,
  percentageBps: { default: null, max: 10_000, min: 1, type: Number }, redeemedCount: nonNegativeIntegerField(),
  restrictions: { default: () => ({}), type: restrictionSchema }, startsAt: { default: null, type: Date },
  usageLimit: { default: null, min: 1, type: Number },
}, baseSchemaOptions);
discountSchema.pre("validate", function validateDiscountRule() {
  if (this.discountType === "fixed" && (this.fixedAmountPaise === null || this.percentageBps !== null || this.maximumDiscountPaise !== null)) this.invalidate("fixedAmountPaise", "Fixed discount configuration is invalid.");
  if (this.discountType === "percentage" && (this.percentageBps === null || this.fixedAmountPaise !== null)) this.invalidate("percentageBps", "Percentage discount configuration is invalid.");
  if (this.startsAt != null && this.expiresAt != null && this.expiresAt.getTime() <= this.startsAt.getTime()) this.invalidate("expiresAt", "Expiry must be after start time.");
});
discountSchema.index({ brandId: 1, code: 1 }, { name: "discount_brand_code_unique", unique: true });
discountSchema.index({ brandId: 1, active: 1, expiresAt: 1 }, { name: "discount_active_expiry" });

export const couponClaimSchema = new Schema({
  brandId: { immutable: true, ref: "Brand", required: true, type: Schema.Types.ObjectId }, checkoutIdempotencyKey: { ...requiredString, immutable: true },
  code: { ...requiredString, immutable: true, uppercase: true }, committedAt: { default: null, type: Date },
  discountId: { immutable: true, ref: "Discount", required: true, type: Schema.Types.ObjectId }, discountPaise: { ...nonNegativeIntegerField(), immutable: true },
  releasedAt: { default: null, type: Date }, status: { default: "active", enum: ["active", "committed", "released"], type: String },
}, baseSchemaOptions);
couponClaimSchema.index({ brandId: 1, checkoutIdempotencyKey: 1 }, { name: "coupon_claim_checkout_unique", unique: true });
couponClaimSchema.index({ brandId: 1, discountId: 1, status: 1 }, { name: "coupon_claim_discount_status" });

export type Discount = InferSchemaType<typeof discountSchema>;
export type CouponClaim = InferSchemaType<typeof couponClaimSchema>;
export const DiscountModel = (models.Discount as Model<Discount> | undefined) ?? model<Discount>("Discount", discountSchema);
export const CouponClaimModel = (models.CouponClaim as Model<CouponClaim> | undefined) ?? model<CouponClaim>("CouponClaim", couponClaimSchema);
