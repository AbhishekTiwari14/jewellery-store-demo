import { Types } from "mongoose";
import { CollectionModel, ProductModel } from "../models/index.js";
import type { AdminProductRecord } from "./admin-catalogue-repository.js";
export type TransferCollection = Readonly<{ _id: Types.ObjectId; name: string; slug: string }>;
export interface CatalogueTransferRepositoryPort { findProductBySlug(brandId: string, slug: string): Promise<AdminProductRecord | null>; findSkuOwner(brandId: string, sku: string): Promise<string | null>; listCollections(brandId: string): Promise<readonly TransferCollection[]>; listProducts(brandId: string): Promise<readonly AdminProductRecord[]>; }
export class CatalogueTransferRepository implements CatalogueTransferRepositoryPort {
  public async findProductBySlug(brandId: string, slug: string) { return ProductModel.findOne({ brandId: new Types.ObjectId(brandId), slug }).lean<AdminProductRecord>(); }
  public async findSkuOwner(brandId: string, sku: string) { const record = await ProductModel.findOne({ brandId: new Types.ObjectId(brandId), "variants.sku": sku }).select("_id").lean<{ _id: Types.ObjectId }>(); return record?._id.toString() ?? null; }
  public async listCollections(brandId: string) { return CollectionModel.find({ brandId: new Types.ObjectId(brandId), deletedAt: null }).select("name slug").sort({ slug: 1 }).lean<TransferCollection[]>(); }
  public async listProducts(brandId: string) { return ProductModel.find({ brandId: new Types.ObjectId(brandId), deletedAt: null, status: { $ne: "archived" } }).sort({ slug: 1, _id: 1 }).lean<AdminProductRecord[]>(); }
}
