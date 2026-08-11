import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CloudinaryStorageProvider } from "./storage-provider.js";

const now = new Date("2026-08-11T12:00:00.000Z");
const timestamp = String(Math.floor(now.getTime() / 1_000));
const credentials = { apiKey: "api-key", apiSecret: "api-secret", cloudName: "white-label-cloud" };

function sha1(value: string): string { return createHash("sha1").update(value).digest("hex"); }

afterEach(() => vi.unstubAllGlobals());

describe("CloudinaryStorageProvider", () => {
  it("signs authenticated uploads without exposing the API secret", async () => {
    const fetchMock = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify({ asset_id: "asset-1", bytes: 12, format: "png", height: 20, public_id: "folder/image", secure_url: "https://res.cloudinary.com/white-label-cloud/image/upload/folder/image.png", width: 20 }), { headers: { "Content-Type": "application/json" }, status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const provider = new CloudinaryStorageProvider(credentials, () => now);

    await expect(provider.upload({ bytes: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]), folder: "jewellery/brand/product", mimeType: "image/png" })).resolves.toMatchObject({ format: "png", publicId: "folder/image" });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://api.cloudinary.com/v1_1/white-label-cloud/image/upload");
    expect(init?.body).toBeInstanceOf(FormData);
    const body = init?.body as FormData;
    expect(body.get("api_key")).toBe("api-key");
    expect(body.get("signature")).toBe(sha1(`folder=jewellery/brand/product&overwrite=false&timestamp=${timestamp}api-secret`));
    expect([...body.values()]).not.toContain("api-secret");
  });

  it("uses a signed destroy request with CDN invalidation", async () => {
    const fetchMock = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify({ result: "ok" }), { headers: { "Content-Type": "application/json" }, status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const provider = new CloudinaryStorageProvider(credentials, () => now);

    await provider.delete("jewellery/brand/product/image");

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://api.cloudinary.com/v1_1/white-label-cloud/image/destroy");
    expect(init?.body).toBeInstanceOf(URLSearchParams);
    const body = init?.body as URLSearchParams;
    expect(body.get("invalidate")).toBe("true");
    expect(body.get("signature")).toBe(sha1(`invalidate=true&public_id=jewellery/brand/product/image&timestamp=${timestamp}api-secret`));
  });
});
