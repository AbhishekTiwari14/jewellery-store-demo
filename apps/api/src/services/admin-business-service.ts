import { privateBrandSettingsSchema, storefrontContentSchema, type PrivateBrandSettings, type PrivateBrandSettingsInput, type StorefrontContent } from "@jewellery/config";
import { ERROR_CODES, adminDiscountDeleteResultSchema, adminDiscountListSchema, adminDiscountViewSchema, type AdminDiscountDeleteResult, type AdminDiscountInput, type AdminDiscountList, type AdminDiscountListQuery, type AdminDiscountView } from "@jewellery/contracts";
import { AppError } from "../errors/app-error.js";
import { AdminBusinessRepository, type AdminBrandRecord, type AdminBusinessActor, type AdminBusinessRepositoryPort } from "../repositories/admin-business-repository.js";
import { DiscountRepository, type DiscountRecord, type DiscountRepositoryPort } from "../repositories/discount-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";

export interface AdminBusinessServicePort {
  archiveDiscount(principal: AdminAuthenticatedPrincipal, discountId: string): Promise<AdminDiscountDeleteResult>;
  createDiscount(principal: AdminAuthenticatedPrincipal, input: AdminDiscountInput): Promise<AdminDiscountView>;
  getContent(principal: AdminAuthenticatedPrincipal): Promise<StorefrontContent>;
  getDiscount(principal: AdminAuthenticatedPrincipal, discountId: string): Promise<AdminDiscountView>;
  getSettings(principal: AdminAuthenticatedPrincipal): Promise<PrivateBrandSettings>;
  listDiscounts(principal: AdminAuthenticatedPrincipal, query: AdminDiscountListQuery): Promise<AdminDiscountList>;
  updateContent(principal: AdminAuthenticatedPrincipal, input: StorefrontContent): Promise<StorefrontContent>;
  updateDiscount(principal: AdminAuthenticatedPrincipal, discountId: string, input: AdminDiscountInput): Promise<AdminDiscountView>;
  updateSettings(principal: AdminAuthenticatedPrincipal, input: PrivateBrandSettingsInput): Promise<PrivateBrandSettings>;
}
const actor = (principal: AdminAuthenticatedPrincipal): AdminBusinessActor => ({ adminUserId: principal.user.id, brandId: principal.brandId, name: principal.user.name });
function view(record: DiscountRecord): AdminDiscountView { return adminDiscountViewSchema.parse({
  active: record.active, claimedCount: record.claimedCount, code: record.code, createdAt: record.createdAt.toISOString(), description: record.description,
  discountId: record._id.toString(), discountType: record.discountType, expiresAt: record.expiresAt?.toISOString(), fixedAmountPaise: record.fixedAmountPaise ?? undefined,
  maximumDiscountPaise: record.maximumDiscountPaise ?? undefined, minimumOrderPaise: record.minimumOrderPaise, name: record.name,
  percentageBps: record.percentageBps ?? undefined, redeemedCount: record.redeemedCount, restrictions: { categories: record.restrictions.categories,
    collectionIds: record.restrictions.collectionIds.map(String), productIds: record.restrictions.productIds.map(String) }, startsAt: record.startsAt?.toISOString(),
  updatedAt: record.updatedAt.toISOString(), usageLimit: record.usageLimit ?? undefined,
}); }
export class AdminBusinessService implements AdminBusinessServicePort {
  public constructor(private readonly discounts: DiscountRepositoryPort = new DiscountRepository(), private readonly business: AdminBusinessRepositoryPort = new AdminBusinessRepository(), private readonly now: () => Date = () => new Date()) {}
  public async listDiscounts(principal: AdminAuthenticatedPrincipal, query: AdminDiscountListQuery) { const result = await this.discounts.list(principal.brandId, query); return adminDiscountListSchema.parse({ items: result.items.map(view), pagination: { page: query.page, pageSize: query.pageSize, totalItems: result.totalItems, totalPages: result.totalItems === 0 ? 0 : Math.ceil(result.totalItems / query.pageSize) } }); }
  public async getDiscount(principal: AdminAuthenticatedPrincipal, discountId: string) { return view(await this.requireDiscount(principal.brandId, discountId)); }
  public async createDiscount(principal: AdminAuthenticatedPrincipal, input: AdminDiscountInput) { await this.validateReferences(principal.brandId, input); try { const record = await this.discounts.create(principal.brandId, input); await this.business.appendAudit(actor(principal), "discount_created", [`Created discount ${record.code}.`], record._id.toString()); return view(record); } catch (error: unknown) { if (this.duplicate(error)) throw this.conflict("Discount code is already in use."); throw error; } }
  public async updateDiscount(principal: AdminAuthenticatedPrincipal, discountId: string, input: AdminDiscountInput) { await this.requireDiscount(principal.brandId, discountId); await this.validateReferences(principal.brandId, input); try { const record = await this.discounts.update(principal.brandId, discountId, input); if (record === null) throw this.notFound(); await this.business.appendAudit(actor(principal), "discount_updated", [`Updated discount ${record.code}.`], discountId); return view(record); } catch (error: unknown) { if (this.duplicate(error)) throw this.conflict("Discount code is already in use."); throw error; } }
  public async archiveDiscount(principal: AdminAuthenticatedPrincipal, discountId: string) { await this.requireDiscount(principal.brandId, discountId); await this.discounts.archive(principal.brandId, discountId, this.now()); await this.business.appendAudit(actor(principal), "discount_archived", ["Archived discount."], discountId); return adminDiscountDeleteResultSchema.parse({ archived: true }); }
  public async getContent(principal: AdminAuthenticatedPrincipal) { return storefrontContentSchema.parse((await this.requireBrand(principal.brandId)).content); }
  public async updateContent(principal: AdminAuthenticatedPrincipal, input: StorefrontContent) { const parsed = storefrontContentSchema.parse(input); await this.business.updateContent(principal.brandId, parsed); await this.business.appendAudit(actor(principal), "content_updated", ["Updated storefront content."]); return parsed; }
  public async getSettings(principal: AdminAuthenticatedPrincipal) { return this.settingsView(principal.brandId, await this.requireBrand(principal.brandId)); }
  public async updateSettings(principal: AdminAuthenticatedPrincipal, input: PrivateBrandSettingsInput) { await this.business.updateSettings(principal.brandId, input); await this.business.appendAudit(actor(principal), "settings_updated", ["Updated protected business settings."]); return this.getSettings(principal); }
  private async validateReferences(brandId: string, input: AdminDiscountInput) { if (!await this.business.discountReferencesExist(brandId, input.restrictions.productIds, input.restrictions.collectionIds)) throw new AppError({ code: ERROR_CODES.BAD_REQUEST, message: "A discount restriction references an unavailable product or collection.", statusCode: 400 }); }
  private async requireDiscount(brandId: string, id: string) { const record = await this.discounts.findById(brandId, id); if (record === null) throw this.notFound(); return record; }
  private async requireBrand(brandId: string) { const brand = await this.business.getBrand(brandId); if (brand === null) throw new AppError({ code: ERROR_CODES.NOT_FOUND, message: "Brand settings were not found.", statusCode: 404 }); return brand; }
  private settingsView(brandId: string, brand: AdminBrandRecord) { return privateBrandSettingsSchema.parse({ brandId, contact: { email: brand.contact.email, phone: brand.contact.phone, ...(brand.contact.instagramUrl == null ? {} : { instagramUrl: brand.contact.instagramUrl }), ...(brand.contact.whatsappPhone == null ? {} : { whatsappPhone: brand.contact.whatsappPhone }) }, features: brand.features, legalName: brand.legalName ?? brand.name, name: brand.name, reportRecipients: brand.reportRecipients, tagline: brand.tagline ?? brand.content.hero.body, theme: brand.theme, timezone: brand.timezone }); }
  private duplicate(error: unknown) { return typeof error === "object" && error !== null && "code" in error && error.code === 11_000; }
  private conflict(message: string) { return new AppError({ code: ERROR_CODES.CONFLICT, message, statusCode: 409 }); }
  private notFound() { return new AppError({ code: ERROR_CODES.NOT_FOUND, message: "Discount was not found.", statusCode: 404 }); }
}
