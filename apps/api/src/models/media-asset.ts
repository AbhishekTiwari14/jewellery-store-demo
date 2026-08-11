import mongoose, { type InferSchemaType, type Model } from "mongoose";
import { MEDIA_UPLOAD_CONTEXTS } from "@jewellery/contracts";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;
export const mediaAssetSchema = new Schema({
  brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
  bytes: { min: 1, required: true, type: Number },
  context: { enum: MEDIA_UPLOAD_CONTEXTS, required: true, type: String },
  createdByAdminUserId: { ref: "AdminUser", required: true, type: Schema.Types.ObjectId },
  deletedAt: { default: null, type: Date },
  format: { enum: ["jpeg", "png", "webp"], required: true, type: String },
  height: { default: null, min: 1, type: Number },
  provider: { default: "cloudinary", enum: ["cloudinary"], type: String },
  providerAssetId: requiredString,
  publicId: requiredString,
  url: requiredString,
  width: { default: null, min: 1, type: Number },
}, baseSchemaOptions);
mediaAssetSchema.index({ provider: 1, publicId: 1 }, { name: "media_provider_public_unique", unique: true });
mediaAssetSchema.index({ brandId: 1, deletedAt: 1, createdAt: -1 }, { name: "media_brand_status" });
export type MediaAssetRecord = InferSchemaType<typeof mediaAssetSchema>;
export const MediaAssetModel = (models.MediaAsset as Model<MediaAssetRecord> | undefined) ?? model<MediaAssetRecord>("MediaAsset", mediaAssetSchema);
