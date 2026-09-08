import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import type { MediaUploadQuery } from "@jewellery/contracts";

import type { MediaRepositoryPort, StoredMediaAsset } from "../repositories/media-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { MediaService } from "./media-service.js";
import type { StorageProvider, StorageUpload } from "./storage-provider.js";

const brandId = new Types.ObjectId().toString();
const userId = new Types.ObjectId().toString();
const assetId = new Types.ObjectId();
const principal: AdminAuthenticatedPrincipal = {
  brandId,
  brandName: "Configurable Jewellery",
  expiresAt: new Date("2026-08-12T00:00:00.000Z"),
  permissions: ["media.manage"],
  sessionId: new Types.ObjectId().toString(),
  user: { email: "owner@example.test", id: userId, name: "Owner", role: "owner" },
};

class FakeStorage implements StorageProvider {
  public readonly deleted: string[] = [];
  public readonly uploads: Array<Readonly<{ folder: string; mimeType: string }>> = [];
  public async delete(publicId: string): Promise<void> { this.deleted.push(publicId); }
  public async upload(input: Readonly<{ bytes: Buffer; folder: string; mimeType: string }>): Promise<StorageUpload> {
    this.uploads.push({ folder: input.folder, mimeType: input.mimeType });
    return { assetId: "provider-asset", bytes: input.bytes.length, format: "png", height: 32, publicId: "managed/public-id", secureUrl: "https://res.cloudinary.com/example/image/upload/managed.png", width: 32 };
  }
}

class FakeMediaRepository implements MediaRepositoryPort {
  public active: StoredMediaAsset | null = { _id: assetId, publicId: "managed/public-id", url: "https://res.cloudinary.com/example/image/upload/managed.png" };
  public createFailure = false;
  public deletedAt: Date | undefined;
  public referenced = false;
  public async create(_brandId: string, _adminUserId: string, _context: MediaUploadQuery["context"], upload: StorageUpload): Promise<StoredMediaAsset> { if (this.createFailure) throw new Error("Metadata unavailable."); return { _id: assetId, publicId: "managed/public-id", url: upload.secureUrl }; }
  public async findActive(requestedBrandId: string, id: string): Promise<StoredMediaAsset | null> { return requestedBrandId === brandId && id === assetId.toString() ? this.active : null; }
  public async isReferenced(): Promise<boolean> { return this.referenced; }
  public async markDeleted(requestedBrandId: string, id: string, deletedAt: Date): Promise<boolean> { if (requestedBrandId !== brandId || id !== assetId.toString() || this.active === null) return false; this.active = null; this.deletedAt = deletedAt; return true; }
}

const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);

describe("MediaService", () => {
  it("validates actual image bytes and stores uploads in a brand-scoped folder", async () => {
    const storage = new FakeStorage();
    const service = new MediaService(storage, new FakeMediaRepository());

    const result = await service.upload(principal, "storefront", png);

    expect(storage.uploads).toEqual([{ folder: `jewellery/${brandId}/storefront`, mimeType: "image/png" }]);
    expect(result).toMatchObject({ bytes: png.length, format: "png", mediaAssetId: assetId.toString() });
  });

  it("rejects spoofed or oversized content before calling storage", async () => {
    const storage = new FakeStorage();
    const service = new MediaService(storage, new FakeMediaRepository());

    await expect(service.upload(principal, "brand", Buffer.from("not an image"))).rejects.toMatchObject({ code: "VALIDATION_ERROR", statusCode: 400 });
    await expect(service.upload(principal, "brand", Buffer.alloc(5 * 1_024 * 1_024 + 1))).rejects.toMatchObject({ code: "VALIDATION_ERROR", statusCode: 400 });
    expect(storage.uploads).toHaveLength(0);
  });

  it("deletes only an active asset owned by the authenticated brand", async () => {
    const storage = new FakeStorage();
    const repository = new FakeMediaRepository();
    const service = new MediaService(storage, repository, () => new Date("2026-08-11T12:00:00.000Z"));

    await expect(service.delete({ ...principal, brandId: new Types.ObjectId().toString() }, assetId.toString())).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(storage.deleted).toHaveLength(0);

    repository.referenced = true;
    await expect(service.delete(principal, assetId.toString())).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });
    expect(storage.deleted).toHaveLength(0);
    repository.referenced = false;

    await expect(service.delete(principal, assetId.toString())).resolves.toEqual({ deleted: true });
    expect(storage.deleted).toEqual(["managed/public-id"]);
    expect(repository.deletedAt?.toISOString()).toBe("2026-08-11T12:00:00.000Z");
  });

  it("removes an uploaded provider asset when metadata persistence fails", async () => {
    const storage = new FakeStorage();
    const repository = new FakeMediaRepository();
    repository.createFailure = true;
    const service = new MediaService(storage, repository);

    await expect(service.upload(principal, "brand", png)).rejects.toThrow("Metadata unavailable.");
    expect(storage.deleted).toEqual(["managed/public-id"]);
  });
});
