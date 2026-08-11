import { DEFAULT_STOREFRONT_CONTENT, brandConfigurationDocumentSchema, type BrandConfigurationDocument } from "@jewellery/config";
import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import type { AdminBrandRecord, AdminBusinessRepositoryPort } from "../repositories/admin-business-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { AdminBusinessService } from "./admin-business-service.js";

const brandId = new Types.ObjectId().toString();
const principal: AdminAuthenticatedPrincipal = {
  brandId, brandName: "Original Brand", expiresAt: new Date("2026-08-12T00:00:00.000Z"), permissions: ["brand.manage"], sessionId: new Types.ObjectId().toString(),
  user: { email: "owner@example.test", id: new Types.ObjectId().toString(), name: "Owner", role: "owner" },
};

class FakeBusinessRepository implements AdminBusinessRepositoryPort {
  public readonly audits: string[] = [];
  public brand: AdminBrandRecord = {
    _id: new Types.ObjectId(brandId), contact: { email: "care@original.example", phone: "+919000000001" }, content: DEFAULT_STOREFRONT_CONTENT,
    features: { analyticsEnabled: true, discountCodesEnabled: true, orderTrackingEnabled: true, searchEnabled: true }, legalName: "Original Brand Private Limited", name: "Original Brand", reportRecipients: ["owner@original.example"],
    seo: { description: "Original brand description.", title: "Original Brand" }, tagline: "The original tagline.", theme: { accentColour: "#B8894A", backgroundColour: "#FAF7F2", bodyFontFamily: "Inter", headingFontFamily: "Georgia", primaryColour: "#241B18", secondaryColour: "#E9DED2", textColour: "#332925" }, timezone: "Asia/Kolkata",
  };
  public async appendAudit(_actor: Parameters<AdminBusinessRepositoryPort["appendAudit"]>[0], action: Parameters<AdminBusinessRepositoryPort["appendAudit"]>[1]): Promise<void> { this.audits.push(action); }
  public async discountReferencesExist(): Promise<boolean> { return true; }
  public async getBrand(requestedBrandId: string): Promise<AdminBrandRecord | null> { return requestedBrandId === brandId ? this.brand : null; }
  public async updateContent(_brandId: string, content: BrandConfigurationDocument["content"]): Promise<void> { this.brand = { ...this.brand, content }; }
  public async updateConfiguration(_brandId: string, document: BrandConfigurationDocument): Promise<void> { this.applySettings(document.settings, document.content); }
  public async updateSettings(_brandId: string, settings: BrandConfigurationDocument["settings"]): Promise<void> { this.applySettings(settings, this.brand.content); }
  private applySettings(settings: BrandConfigurationDocument["settings"], content: BrandConfigurationDocument["content"]): void {
    this.brand = {
      ...this.brand,
      contact: {
        email: settings.contact.email,
        phone: settings.contact.phone,
        ...(settings.contact.facebookUrl === undefined ? {} : { facebookUrl: settings.contact.facebookUrl }),
        ...(settings.contact.instagramUrl === undefined ? {} : { instagramUrl: settings.contact.instagramUrl }),
        ...(settings.contact.pinterestUrl === undefined ? {} : { pinterestUrl: settings.contact.pinterestUrl }),
        ...(settings.contact.whatsappPhone === undefined ? {} : { whatsappPhone: settings.contact.whatsappPhone }),
        ...(settings.contact.youtubeUrl === undefined ? {} : { youtubeUrl: settings.contact.youtubeUrl }),
      },
      content,
      ...(settings.faviconUrl === undefined ? {} : { faviconUrl: settings.faviconUrl }),
      features: settings.features,
      legalName: settings.legalName,
      ...(settings.logoUrl === undefined ? {} : { logoUrl: settings.logoUrl }),
      name: settings.name,
      reportRecipients: [...settings.reportRecipients],
      seo: settings.seo,
      tagline: settings.tagline,
      theme: settings.theme,
      timezone: settings.timezone,
    };
  }
}

describe("AdminBusinessService brand configuration transfer", () => {
  it("exports only versioned configuration and restores it with an audit entry", async () => {
    const repository = new FakeBusinessRepository();
    const service = new AdminBusinessService(undefined, repository);
    const exported = await service.exportConfiguration(principal);

    expect(brandConfigurationDocumentSchema.parse(exported)).toEqual(exported);
    expect(exported).not.toHaveProperty("brandId");
    expect(exported.settings).not.toHaveProperty("brandId");
    expect(exported).not.toHaveProperty("apiSecret");

    const imported: BrandConfigurationDocument = { ...exported, settings: { ...exported.settings, name: "Rebranded House", seo: { description: "A completely rebranded jewellery house.", title: "Rebranded House" } } };
    const result = await service.importConfiguration(principal, imported);

    expect(result).toMatchObject({ brandId, name: "Rebranded House", seo: { title: "Rebranded House" } });
    expect(repository.audits).toEqual(["configuration_imported"]);
  });
});
