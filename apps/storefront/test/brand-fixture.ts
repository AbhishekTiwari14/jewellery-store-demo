import {
  DEFAULT_STOREFRONT_CONTENT,
  createDefaultStorefrontMerchandising,
  type BrandConfig,
} from "@jewellery/config";

export const brandFixture: BrandConfig = {
  brandId: "brand-test-id",
  contact: {
    email: "care@example.test",
    instagramUrl: "https://instagram.com/example",
    phone: "+919000000001",
    whatsappPhone: "+919000000002",
  },
  content: DEFAULT_STOREFRONT_CONTENT,
  currency: "INR",
  features: {
    analyticsEnabled: true,
    discountCodesEnabled: true,
    orderTrackingEnabled: true,
    searchEnabled: true,
  },
  legalName: "Replaceable Brand Private Limited",
  locale: "en-IN",
  name: "Replaceable Brand",
  tagline: "A configurable storefront.",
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
};

export const merchandisingFixture = createDefaultStorefrontMerchandising({
  announcement: brandFixture.content.announcement,
  contact: brandFixture.contact,
});
