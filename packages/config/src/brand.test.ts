import { describe, expect, it } from "vitest";

import { publicBrandConfigSchema } from "./brand.js";

const validBrandConfig = {
  brandId: "demo-jewellery",
  contact: {
    email: "hello@example.test",
    instagramUrl: "https://www.instagram.com/example",
    phone: "+919876543210",
    whatsappPhone: "+919876543210",
  },
  currency: "INR",
  features: {
    analyticsEnabled: true,
    discountCodesEnabled: true,
    orderTrackingEnabled: true,
    searchEnabled: true,
  },
  locale: "en-IN",
  name: "Demo Jewellery",
  theme: {
    accentColour: "#B7791F",
    backgroundColour: "#FFFBEB",
    bodyFontFamily: "Inter",
    headingFontFamily: "Cormorant Garamond",
    primaryColour: "#1C1917",
    secondaryColour: "#78716C",
    textColour: "#292524",
  },
  timezone: "Asia/Kolkata",
} as const;

describe("publicBrandConfigSchema", () => {
  it("parses a valid public brand configuration", () => {
    const result = publicBrandConfigSchema.parse(validBrandConfig);

    expect(result.name).toBe("Demo Jewellery");
    expect(result.currency).toBe("INR");
  });

  it("rejects invalid theme colours", () => {
    const result = publicBrandConfigSchema.safeParse({
      ...validBrandConfig,
      theme: {
        ...validBrandConfig.theme,
        primaryColour: "gold",
      },
    });

    expect(result.success).toBe(false);
  });

  it("rejects unknown fields so secrets cannot leak into public config", () => {
    const result = publicBrandConfigSchema.safeParse({
      ...validBrandConfig,
      paymentSecret: "must-not-be-public",
    });

    expect(result.success).toBe(false);
  });
});
