import { createHash } from "node:crypto";

import { z } from "zod";

export type StorageUpload = Readonly<{ assetId: string; bytes: number; format: "jpeg" | "png" | "webp"; height: number | null; publicId: string; secureUrl: string; width: number | null }>;
export interface StorageProvider { delete(publicId: string): Promise<void>; upload(input: Readonly<{ bytes: Buffer; folder: string; mimeType: string }>): Promise<StorageUpload>; }

const uploadResponseSchema = z.object({ asset_id: z.string().min(1), bytes: z.number().int().positive(), format: z.string(), height: z.number().int().positive().optional(), public_id: z.string().min(1), secure_url: z.url(), width: z.number().int().positive().optional() }).passthrough();
const destroyResponseSchema = z.object({ result: z.enum(["ok", "not found"]) }).passthrough();

function signature(parameters: Readonly<Record<string, string>>, secret: string): string {
  const serialized = Object.entries(parameters).sort(([left], [right]) => left.localeCompare(right)).map(([key, value]) => `${key}=${value}`).join("&");
  return createHash("sha1").update(`${serialized}${secret}`).digest("hex");
}

export class CloudinaryStorageProvider implements StorageProvider {
  public constructor(private readonly config: Readonly<{ apiKey: string; apiSecret: string; cloudName: string }>, private readonly now: () => Date = () => new Date()) {}
  public async upload(input: Readonly<{ bytes: Buffer; folder: string; mimeType: string }>): Promise<StorageUpload> {
    const parameters = { folder: input.folder, overwrite: "false", timestamp: String(Math.floor(this.now().getTime() / 1_000)) };
    const body = new FormData(); body.append("api_key", this.config.apiKey); body.append("file", new Blob([Uint8Array.from(input.bytes)], { type: input.mimeType }), "upload");
    for (const [key, value] of Object.entries(parameters)) body.append(key, value);
    body.append("signature", signature(parameters, this.config.apiSecret));
    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(this.config.cloudName)}/image/upload`, { body, method: "POST", signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`Cloudinary upload failed with HTTP ${response.status}.`);
    const parsed = uploadResponseSchema.parse(await response.json());
    const format = parsed.format === "jpg" ? "jpeg" : parsed.format;
    if (format !== "jpeg" && format !== "png" && format !== "webp") throw new Error("Cloudinary returned an unsupported image format.");
    return { assetId: parsed.asset_id, bytes: parsed.bytes, format, height: parsed.height ?? null, publicId: parsed.public_id, secureUrl: parsed.secure_url, width: parsed.width ?? null };
  }
  public async delete(publicId: string): Promise<void> {
    const parameters = { invalidate: "true", public_id: publicId, timestamp: String(Math.floor(this.now().getTime() / 1_000)) };
    const body = new URLSearchParams({ api_key: this.config.apiKey, ...parameters, signature: signature(parameters, this.config.apiSecret) });
    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(this.config.cloudName)}/image/destroy`, { body, headers: { "Content-Type": "application/x-www-form-urlencoded" }, method: "POST", signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`Cloudinary deletion failed with HTTP ${response.status}.`);
    destroyResponseSchema.parse(await response.json());
  }
}
