import { adminProductViewSchema, type AdminProductInput } from "@jewellery/contracts";
import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import type { AdminProductRecord } from "../repositories/admin-catalogue-repository.js";
import type { CatalogueTransferRepositoryPort, TransferCollection } from "../repositories/catalogue-transfer-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import type { AdminCatalogueServicePort } from "./admin-catalogue-service.js";
import { CatalogueTransferService } from "./catalogue-transfer-service.js";

const productId = new Types.ObjectId();
const collectionId = new Types.ObjectId();
const variantId = new Types.ObjectId();
const inventoryItemId = new Types.ObjectId();
const principal: AdminAuthenticatedPrincipal = {
  brandId: new Types.ObjectId().toString(), brandName: "Portable Jewellery", expiresAt: new Date("2026-08-12T00:00:00.000Z"), permissions: ["catalogue.manage"], sessionId: new Types.ObjectId().toString(),
  user: { email: "manager@example.test", id: new Types.ObjectId().toString(), name: "Manager", role: "manager" },
};
const collection: TransferCollection = { _id: collectionId, name: "Signature", slug: "signature" };
const product: AdminProductRecord = {
  _id: productId, badges: ["New"], category: "rings", collectionIds: [collectionId], description: "A ring with light, texture and balance.", isFeatured: true,
  media: [{ alt: "Portable ring", sortOrder: 0, url: "https://images.example.test/ring.png" }], name: "Portable Ring", publishedAt: null,
  seo: { description: "Portable ring description", title: "Portable Ring" }, shortDescription: "A portable catalogue fixture.", slug: "portable-ring", status: "draft", tags: ["gold"], updatedAt: new Date("2026-08-11T00:00:00.000Z"),
  variants: [{ _id: variantId, colour: "Gold", compareAtPricePaise: 225_000, finish: "Polished", inventoryItemId, isActive: true, material: "18k gold vermeil", pricePaise: 200_000, size: "12", sku: "PORT-RING-12", title: "Size 12", weightGrams: 4.2 }],
};

class FakeTransferRepository implements CatalogueTransferRepositoryPort {
  public product: AdminProductRecord | null = product;
  public async findProductBySlug(_brandId: string, slug: string) { return slug === product.slug ? this.product : null; }
  public async findSkuOwner(_brandId: string, sku: string) { return sku === "PORT-RING-12" ? productId.toString() : null; }
  public async listCollections() { return [collection]; }
  public async listProducts() { return this.product === null ? [] : [this.product]; }
}

class FakeCatalogueService implements AdminCatalogueServicePort {
  public readonly updates: AdminProductInput[] = [];
  public async createCollection(): Promise<never> { throw new Error("Not used."); }
  public async createProduct(): Promise<never> { throw new Error("Not used."); }
  public async duplicateProduct(): Promise<never> { throw new Error("Not used."); }
  public async getCollection(): Promise<never> { throw new Error("Not used."); }
  public async getCollectionOptions(): Promise<never> { throw new Error("Not used."); }
  public async getProduct(): Promise<never> { throw new Error("Not used."); }
  public async listCollections(): Promise<never> { throw new Error("Not used."); }
  public async listProducts(): Promise<never> { throw new Error("Not used."); }
  public async transitionCollection(): Promise<never> { throw new Error("Not used."); }
  public async transitionProduct(): Promise<never> { throw new Error("Not used."); }
  public async updateCollection(): Promise<never> { throw new Error("Not used."); }
  public async updateProduct(_principal: AdminAuthenticatedPrincipal, entityId: string, input: AdminProductInput) {
    this.updates.push(input);
    return adminProductViewSchema.parse({ ...input, auditTrail: [], productId: entityId, status: "draft", updatedAt: "2026-08-11T12:00:00.000Z", variants: input.variants.map((variant) => ({ ...variant, variantId: variant.variantId ?? new Types.ObjectId().toString() })) });
  }
}

describe("CatalogueTransferService", () => {
  it("exports a deterministic one-row-per-variant CSV and imports only after a matching dry-run", async () => {
    const catalogue = new FakeCatalogueService();
    const service = new CatalogueTransferService(new FakeTransferRepository(), catalogue, () => new Date("2026-08-11T12:00:00.000Z"));

    const exported = await service.export(principal);
    expect(exported.filename).toBe("products-2026-08-11.csv");
    expect(exported.content).toContain('"A ring with light, texture and balance."');
    expect(exported.content).not.toContain("onHand");

    const reviewed = await service.dryRun(principal, exported.content);
    expect(reviewed).toMatchObject({ canImport: true, productCount: 1, variantCount: 1 });
    await expect(service.import(principal, exported.content, reviewed.dryRunToken)).resolves.toEqual({ createdCount: 0, updatedCount: 1, variantCount: 1 });
    expect(catalogue.updates[0]?.variants[0]).toMatchObject({ pricePaise: 200_000, sku: "PORT-RING-12" });
  });

  it("reports invalid files and rejects an import token for different CSV content", async () => {
    const service = new CatalogueTransferService(new FakeTransferRepository(), new FakeCatalogueService());
    await expect(service.dryRun(principal, "slug,name\nwrong,row")).resolves.toMatchObject({ canImport: false, issues: [expect.objectContaining({ row: 1 })] });
    await expect(service.import(principal, "slug,name\nwrong,row", "0".repeat(64))).rejects.toMatchObject({ code: "BAD_REQUEST", statusCode: 400 });
  });
});
