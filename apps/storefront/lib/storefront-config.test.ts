import { afterEach, describe, expect, it, vi } from "vitest";

import {
  brandFixture,
  merchandisingFixture,
} from "../test/brand-fixture";
import { fetchStorefrontConfig } from "./storefront-config";

const originalApiUrl = process.env.NEXT_PUBLIC_API_URL;

afterEach(() => {
  vi.unstubAllGlobals();

  if (originalApiUrl === undefined) {
    delete process.env.NEXT_PUBLIC_API_URL;
  } else {
    process.env.NEXT_PUBLIC_API_URL = originalApiUrl;
  }
});

describe("fetchStorefrontConfig", () => {
  it("accepts a valid public API envelope", async () => {
    process.env.NEXT_PUBLIC_API_URL = "https://api.example.test";
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            brand: brandFixture,
            demoMode: true,
            merchandising: merchandisingFixture,
            paymentMode: "demo",
          },
          success: true,
        }),
        { headers: { "Content-Type": "application/json" }, status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchStorefrontConfig()).resolves.toEqual({
      brand: brandFixture,
      demoMode: true,
      merchandising: merchandisingFixture,
      paymentMode: "demo",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/api/v1/brand-config",
      expect.objectContaining({ next: { revalidate: 60 } }),
    );
  });

  it("rejects malformed or private fields in the API response", async () => {
    process.env.NEXT_PUBLIC_API_URL = "https://api.example.test";
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              brand: { ...brandFixture, paymentSecret: "must-not-be-public" },
              demoMode: true,
              merchandising: merchandisingFixture,
              paymentMode: "demo",
            },
            success: true,
          }),
          { headers: { "Content-Type": "application/json" }, status: 200 },
        ),
      ),
    );

    await expect(fetchStorefrontConfig()).rejects.toThrow(
      "did not match the public contract",
    );
  });

  it("turns an unavailable API into a safe storefront error", async () => {
    process.env.NEXT_PUBLIC_API_URL = "https://api.example.test";
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 503 })),
    );

    await expect(fetchStorefrontConfig()).rejects.toThrow("HTTP 503");
  });
});
