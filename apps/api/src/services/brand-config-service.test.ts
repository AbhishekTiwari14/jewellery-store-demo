import { ERROR_CODES } from "@jewellery/contracts";
import { describe, expect, it } from "vitest";

import { BrandModel } from "../models/index.js";
import type { BrandConfigRepositoryPort } from "../repositories/brand-config-repository.js";
import { BrandConfigService } from "./brand-config-service.js";

function createBrandDocument() {
  return new BrandModel({
    brandKey: "replaceable-brand",
    contact: {
      email: "care@example.test",
      instagramUrl: "https://instagram.com/example",
      phone: "+919000000001",
      whatsappPhone: "+919000000002",
    },
    currency: "INR",
    deletedAt: null,
    features: {
      analyticsEnabled: true,
      discountCodesEnabled: true,
      orderTrackingEnabled: true,
      searchEnabled: true,
    },
    legalName: "Replaceable Brand Private Limited",
    locale: "en-IN",
    name: "Replaceable Brand",
    tagline: "A configurable identity.",
    theme: {
      accentColour: "#B8894A",
      backgroundColour: "#FAF7F2",
      bodyFontFamily: "Inter",
      headingFontFamily: "Georgia",
      primaryColour: "#241B18",
      secondaryColour: "#E9DED2",
      textColour: "#332925",
    },
    timezone: "Asia/Kolkata",
  });
}

describe("BrandConfigService", () => {
  it("projects only validated public brand fields", async () => {
    const brand = createBrandDocument();
    const repository: BrandConfigRepositoryPort = {
      findActiveBrand: async () => brand,
    };
    const service = new BrandConfigService(repository);

    const result = await service.getPublicBrandConfig();

    expect(result.name).toBe("Replaceable Brand");
    expect(result.brandId).toBe(brand._id.toString());
    expect(result).not.toHaveProperty("brandKey");
    expect(result).not.toHaveProperty("deletedAt");
  });

  it("returns a service error when no active brand exists", async () => {
    const repository: BrandConfigRepositoryPort = {
      findActiveBrand: async () => null,
    };
    const service = new BrandConfigService(repository);

    await expect(service.getPublicBrandConfig()).rejects.toMatchObject({
      code: ERROR_CODES.SERVICE_UNAVAILABLE,
      statusCode: 503,
    });
  });
});
