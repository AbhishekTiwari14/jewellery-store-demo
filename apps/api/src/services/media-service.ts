import { ERROR_CODES, mediaAssetSchema, mediaDeleteResultSchema, type MediaAsset, type MediaDeleteResult, type MediaUploadQuery } from "@jewellery/contracts";
import { AppError } from "../errors/app-error.js";
import { MediaRepository, type MediaRepositoryPort } from "../repositories/media-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import type { StorageProvider } from "./storage-provider.js";

const MAX_BYTES = 5 * 1_024 * 1_024;
function detect(bytes: Buffer): Readonly<{ format: "jpeg" | "png" | "webp"; mimeType: string }> | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { format: "jpeg", mimeType: "image/jpeg" };
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { format: "png", mimeType: "image/png" };
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") return { format: "webp", mimeType: "image/webp" };
  return null;
}
export interface MediaServicePort { delete(principal: AdminAuthenticatedPrincipal, mediaAssetId: string): Promise<MediaDeleteResult>; upload(principal: AdminAuthenticatedPrincipal, context: MediaUploadQuery["context"], bytes: Buffer): Promise<MediaAsset>; }
export class MediaService implements MediaServicePort {
  public constructor(private readonly storage: StorageProvider | null, private readonly repository: MediaRepositoryPort = new MediaRepository(), private readonly now: () => Date = () => new Date()) {}
  public async upload(principal: AdminAuthenticatedPrincipal, context: MediaUploadQuery["context"], bytes: Buffer): Promise<MediaAsset> {
    if (this.storage === null) throw new AppError({ code: ERROR_CODES.SERVICE_UNAVAILABLE, message: "Media storage is not configured.", statusCode: 503 });
    if (bytes.length === 0 || bytes.length > MAX_BYTES) throw new AppError({ code: ERROR_CODES.VALIDATION_ERROR, message: "Images must be between 1 byte and 5 MB.", statusCode: 400 });
    const detected = detect(bytes); if (detected === null) throw new AppError({ code: ERROR_CODES.VALIDATION_ERROR, message: "Only genuine JPEG, PNG and WebP images are accepted.", statusCode: 400 });
    const upload = await this.storage.upload({ bytes, folder: `jewellery/${principal.brandId}/${context}`, mimeType: detected.mimeType });
    if (upload.format !== detected.format) {
      await this.storage.delete(upload.publicId);
      throw new Error("Stored image format does not match the validated upload.");
    }
    let record;
    try {
      record = await this.repository.create(principal.brandId, principal.user.id, context, upload);
    } catch (error: unknown) {
      try {
        await this.storage.delete(upload.publicId);
      } catch (cleanupError: unknown) {
        throw new AggregateError([error, cleanupError], "Media metadata persistence and storage cleanup both failed.");
      }
      throw error;
    }
    return mediaAssetSchema.parse({ bytes: upload.bytes, format: upload.format, height: upload.height, mediaAssetId: record._id.toString(), url: upload.secureUrl, width: upload.width });
  }
  public async delete(principal: AdminAuthenticatedPrincipal, mediaAssetId: string): Promise<MediaDeleteResult> {
    if (this.storage === null) throw new AppError({ code: ERROR_CODES.SERVICE_UNAVAILABLE, message: "Media storage is not configured.", statusCode: 503 });
    const asset = await this.repository.findActive(principal.brandId, mediaAssetId); if (asset === null) throw new AppError({ code: ERROR_CODES.NOT_FOUND, message: "Media asset was not found.", statusCode: 404 });
    if (await this.repository.isReferenced(principal.brandId, asset.url)) throw new AppError({ code: ERROR_CODES.CONFLICT, message: "Remove this image from brand or catalogue settings before deleting it.", statusCode: 409 });
    await this.storage.delete(asset.publicId); const changed = await this.repository.markDeleted(principal.brandId, mediaAssetId, this.now()); if (!changed) throw new AppError({ code: ERROR_CODES.CONFLICT, message: "Media asset deletion was already processed.", statusCode: 409 });
    return mediaDeleteResultSchema.parse({ deleted: true });
  }
}
