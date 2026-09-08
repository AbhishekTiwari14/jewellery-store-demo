import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
export const MEDIA_UPLOAD_CONTEXTS = [
  "brand",
  "collection",
  "product",
  "storefront",
] as const;
export const mediaUploadContextSchema = z.enum(MEDIA_UPLOAD_CONTEXTS);
export const mediaUploadQuerySchema = z.object({ context: mediaUploadContextSchema }).strict();
export type MediaUploadQuery = z.infer<typeof mediaUploadQuerySchema>;
export const mediaUploadBodySchema = z.instanceof(Uint8Array).refine((bytes) => bytes.byteLength > 0 && bytes.byteLength <= 5 * 1_024 * 1_024, "Image body must be between 1 byte and 5 MB.");
export type MediaUploadBody = z.infer<typeof mediaUploadBodySchema>;
export const mediaAssetParamsSchema = z.object({ mediaAssetId: objectId }).strict();
export type MediaAssetParams = z.infer<typeof mediaAssetParamsSchema>;
export const mediaAssetSchema = z.object({
  bytes: z.number().int().positive().max(5 * 1_024 * 1_024),
  format: z.enum(["jpeg", "png", "webp"]),
  height: z.number().int().positive().nullable(),
  mediaAssetId: objectId,
  url: z.url(),
  width: z.number().int().positive().nullable(),
}).strict();
export type MediaAsset = z.infer<typeof mediaAssetSchema>;
export const mediaDeleteResultSchema = z.object({ deleted: z.literal(true) }).strict();
export type MediaDeleteResult = z.infer<typeof mediaDeleteResultSchema>;
