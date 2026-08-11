import type { BrandConfigurationDocument, PrivateBrandSettingsInput, StorefrontContent } from "@jewellery/config";
import { Types } from "mongoose";
import { AdminConfigurationAuditModel, BrandModel, CollectionModel, ProductModel } from "../models/index.js";

export type AdminBusinessActor = Readonly<{ adminUserId: string; brandId: string; name: string }>;
export type AdminBrandRecord = Readonly<{ _id: Types.ObjectId; contact: Readonly<{ email: string; phone: string; facebookUrl?: string | null; instagramUrl?: string | null; pinterestUrl?: string | null; whatsappPhone?: string | null; youtubeUrl?: string | null }>; content: StorefrontContent; faviconUrl?: string | null; features: PrivateBrandSettingsInput["features"]; legalName?: string | null; logoUrl?: string | null; name: string; reportRecipients: string[]; seo?: PrivateBrandSettingsInput["seo"] | null; tagline?: string | null; theme: PrivateBrandSettingsInput["theme"]; timezone: string }>;
export interface AdminBusinessRepositoryPort {
  appendAudit(actor: AdminBusinessActor, action: "configuration_imported" | "content_updated" | "discount_archived" | "discount_created" | "discount_updated" | "settings_updated", summary: readonly string[], entityId?: string): Promise<void>;
  discountReferencesExist(brandId: string, productIds: readonly string[], collectionIds: readonly string[]): Promise<boolean>;
  getBrand(brandId: string): Promise<AdminBrandRecord | null>;
  updateContent(brandId: string, content: StorefrontContent): Promise<void>;
  updateConfiguration(brandId: string, document: BrandConfigurationDocument): Promise<void>;
  updateSettings(brandId: string, settings: PrivateBrandSettingsInput): Promise<void>;
}
export class AdminBusinessRepository implements AdminBusinessRepositoryPort {
  public async getBrand(brandId: string) { return BrandModel.findOne({ _id: new Types.ObjectId(brandId), deletedAt: null }).lean<AdminBrandRecord>(); }
  public async updateContent(brandId: string, content: StorefrontContent) { await BrandModel.updateOne({ _id: new Types.ObjectId(brandId), deletedAt: null }, { $set: { content } }, { runValidators: true }); }
  public async updateConfiguration(brandId: string, document: BrandConfigurationDocument) { await BrandModel.updateOne({ _id: new Types.ObjectId(brandId), deletedAt: null }, { $set: { content: document.content, ...document.settings } }, { runValidators: true }); }
  public async updateSettings(brandId: string, settings: PrivateBrandSettingsInput) { await BrandModel.updateOne({ _id: new Types.ObjectId(brandId), deletedAt: null }, { $set: settings }, { runValidators: true }); }
  public async discountReferencesExist(brandId: string, productIds: readonly string[], collectionIds: readonly string[]) {
    const [products, collections] = await Promise.all([ProductModel.countDocuments({ _id: { $in: productIds.map((id) => new Types.ObjectId(id)) }, brandId: new Types.ObjectId(brandId) }), CollectionModel.countDocuments({ _id: { $in: collectionIds.map((id) => new Types.ObjectId(id)) }, brandId: new Types.ObjectId(brandId) })]);
    return products === productIds.length && collections === collectionIds.length;
  }
  public async appendAudit(actor: AdminBusinessActor, action: "configuration_imported" | "content_updated" | "discount_archived" | "discount_created" | "discount_updated" | "settings_updated", summary: readonly string[], entityId?: string) {
    await AdminConfigurationAuditModel.create({ action, actorAdminUserId: new Types.ObjectId(actor.adminUserId), actorName: actor.name,
      brandId: new Types.ObjectId(actor.brandId), changeSummary: summary, ...(entityId === undefined ? {} : { entityId: new Types.ObjectId(entityId) }) });
  }
}
