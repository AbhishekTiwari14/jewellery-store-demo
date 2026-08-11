import { describe, expect, it } from "vitest";

import {
  DEFAULT_STOREFRONT_CONTENT,
  privateBrandSettingsSchema,
  publicBrandConfigSchema,
} from "./brand.js";

const validBrandConfig = {
  brandId: "demo-jewellery",
  contact: {
    email: "hello@example.test",
    instagramUrl: "https://www.instagram.com/example",
    phone: "+919876543210",
    whatsappPhone: "+919876543210",
  },
  content: DEFAULT_STOREFRONT_CONTENT,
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

  it("rejects text and background colours below WCAG AA contrast", () => {
    const result = publicBrandConfigSchema.safeParse({
      ...validBrandConfig,
      theme: {
        ...validBrandConfig.theme,
        backgroundColour: "#FFFFFF",
        textColour: "#AAAAAA",
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.message).toContain("WCAG AA");
  });

  it("rejects unknown fields so secrets cannot leak into public config", () => {
    const result = publicBrandConfigSchema.safeParse({
      ...validBrandConfig,
      paymentSecret: "must-not-be-public",
    });

    expect(result.success).toBe(false);
  });

  it("rejects unsafe public URL schemes and embedded credentials", () => {
    expect(publicBrandConfigSchema.safeParse({ ...validBrandConfig, contact: { ...validBrandConfig.contact, facebookUrl: "javascript:alert(1)" } }).success).toBe(false);
    expect(publicBrandConfigSchema.safeParse({ ...validBrandConfig, logoUrl: "https://user:secret@example.test/logo.png" }).success).toBe(false);
  });

  it("keeps reporting recipients out of the public brand DTO", () => {
    expect(
      publicBrandConfigSchema.safeParse({
        ...validBrandConfig,
        reportRecipients: ["owner@example.test"],
      }).success,
    ).toBe(false);
    expect(
      privateBrandSettingsSchema.parse({
        brandId: "64f1234567890abcdef12345",
        contact: validBrandConfig.contact,
        features: validBrandConfig.features,
        legalName: "Demo Jewellery Private Limited",
        name: validBrandConfig.name,
        reportRecipients: ["owner@example.test"],
        seo: { description: "A configurable jewellery store.", title: "Demo Jewellery" },
        tagline: "Private settings test",
        theme: validBrandConfig.theme,
        timezone: validBrandConfig.timezone,
      }).reportRecipients,
    ).toEqual(["owner@example.test"]);
  });

  it("rejects invalid reporting timezones", () => {
    const result = privateBrandSettingsSchema.safeParse({
      brandId: "64f1234567890abcdef12345",
      contact: validBrandConfig.contact,
      features: validBrandConfig.features,
      legalName: "Demo Jewellery Private Limited",
      name: validBrandConfig.name,
      reportRecipients: [],
      seo: { description: "A configurable jewellery store.", title: "Demo Jewellery" },
      tagline: "Private settings test",
      theme: validBrandConfig.theme,
      timezone: "Moon/Sea-of-Tranquility",
    });

    expect(result.success).toBe(false);
  });
});
