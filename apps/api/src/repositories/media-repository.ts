import { Types } from "mongoose";
import type { MediaUploadQuery } from "@jewellery/contracts";
import { BrandModel, CollectionModel, MediaAssetModel, ProductModel } from "../models/index.js";
import type { StorageUpload } from "../services/storage-provider.js";

export type StoredMediaAsset = Readonly<{ _id: Types.ObjectId; publicId: string; url: string }>;
export interface MediaRepositoryPort { create(brandId: string, adminUserId: string, context: MediaUploadQuery["context"], upload: StorageUpload): Promise<StoredMediaAsset>; findActive(brandId: string, id: string): Promise<StoredMediaAsset | null>; isReferenced(brandId: string, url: string): Promise<boolean>; markDeleted(brandId: string, id: string, deletedAt: Date): Promise<boolean>; }
export class MediaRepository implements MediaRepositoryPort {
  public async create(brandId: string, adminUserId: string, context: MediaUploadQuery["context"], upload: StorageUpload) { const record = await MediaAssetModel.create({ brandId: new Types.ObjectId(brandId), bytes: upload.bytes, context, createdByAdminUserId: new Types.ObjectId(adminUserId), format: upload.format, height: upload.height, providerAssetId: upload.assetId, publicId: upload.publicId, url: upload.secureUrl, width: upload.width }); return { _id: record._id, publicId: record.publicId, url: record.url }; }
  public async findActive(brandId: string, id: string) { return MediaAssetModel.findOne({ _id: new Types.ObjectId(id), brandId: new Types.ObjectId(brandId), deletedAt: null }).select("publicId url").lean<StoredMediaAsset>(); }
  public async isReferenced(brandId: string, url: string) { const owner = new Types.ObjectId(brandId); const [brand, collection, product] = await Promise.all([BrandModel.exists({ _id: owner, deletedAt: null, $or: [{ faviconUrl: url }, { logoUrl: url }, { "seo.ogImageUrl": url }] }), CollectionModel.exists({ brandId: owner, deletedAt: null, heroImageUrl: url }), ProductModel.exists({ brandId: owner, deletedAt: null, "media.url": url })]); return brand !== null || collection !== null || product !== null; }
  public async markDeleted(brandId: string, id: string, deletedAt: Date) { const result = await MediaAssetModel.updateOne({ _id: new Types.ObjectId(id), brandId: new Types.ObjectId(brandId), deletedAt: null }, { $set: { deletedAt } }, { runValidators: true }); return result.modifiedCount === 1; }
}
