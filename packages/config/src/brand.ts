import { z } from "zod";

import { publicStorefrontMerchandisingSchema } from "./storefront-merchandising.js";

const hexColourSchema = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "Colour must be a six-digit hexadecimal value.");

const e164PhoneSchema = z
  .string()
  .regex(/^\+[1-9]\d{7,14}$/, "Phone number must use E.164 format.");
const httpUrlSchema = z.url().refine((value) => {
  const url = new URL(value);
  return (url.protocol === "http:" || url.protocol === "https:") && url.username === "" && url.password === "";
}, "URL must use HTTP or HTTPS without embedded credentials.");

export const BRAND_FONT_FAMILIES = [
  "Cormorant Garamond",
  "Georgia",
  "Inter",
  "Libre Baskerville",
  "Manrope",
  "Playfair Display",
  "Source Sans 3",
] as const;
export const brandFontFamilySchema = z.enum(BRAND_FONT_FAMILIES);

export function relativeLuminance(hexColour: string): number {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hexColour.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return (linear[0] ?? 0) * 0.2126 + (linear[1] ?? 0) * 0.7152 + (linear[2] ?? 0) * 0.0722;
}

export function contrastRatio(firstColour: string, secondColour: string): number {
  const first = relativeLuminance(firstColour); const second = relativeLuminance(secondColour);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export const brandThemeSchema = z
  .object({
    accentColour: hexColourSchema,
    backgroundColour: hexColourSchema,
    bodyFontFamily: brandFontFamilySchema,
    headingFontFamily: brandFontFamilySchema,
    primaryColour: hexColourSchema,
    secondaryColour: hexColourSchema,
    textColour: hexColourSchema,
  })
  .strict()
  .superRefine((theme, context) => {
    if (contrastRatio(theme.textColour, theme.backgroundColour) < 4.5) context.addIssue({ code: "custom", message: "Text and background colours must meet WCAG AA contrast (4.5:1).", path: ["textColour"] });
  });
export type BrandTheme = z.infer<typeof brandThemeSchema>;

export const brandContactSchema = z
  .object({
    email: z.string().trim().email().max(254),
    facebookUrl: httpUrlSchema.optional(),
    instagramUrl: httpUrlSchema.optional(),
    pinterestUrl: httpUrlSchema.optional(),
    phone: e164PhoneSchema,
    whatsappPhone: e164PhoneSchema.optional(),
    youtubeUrl: httpUrlSchema.optional(),
  })
  .strict();
export type BrandContact = z.infer<typeof brandContactSchema>;

export const brandFeatureFlagsSchema = z
  .object({
    analyticsEnabled: z.boolean(),
    discountCodesEnabled: z.boolean(),
    orderTrackingEnabled: z.boolean(),
    searchEnabled: z.boolean(),
  })
  .strict();
export type BrandFeatureFlags = z.infer<typeof brandFeatureFlagsSchema>;

const contentText = (maximum: number) => z.string().trim().min(1).max(maximum);
const contentLink = z.string().trim().regex(/^\/(?!\/)[^\s]*$/, "Storefront links must be relative paths.");
export const storefrontContentSchema = z.object({
  announcement: z.object({ enabled: z.boolean(), text: contentText(180) }).strict(),
  collections: z.object({ body: contentText(500), eyebrow: contentText(80), heading: contentText(160) }).strict(),
  footerDescription: contentText(500),
  hero: z.object({
    body: contentText(500), eyebrow: contentText(80), heading: contentText(180),
    primaryCtaLabel: contentText(80), primaryCtaPath: contentLink,
    secondaryCtaLabel: contentText(80), secondaryCtaPath: contentLink,
  }).strict(),
  productSections: z.object({
    bestSellers: z.object({ body: contentText(500), eyebrow: contentText(80), heading: contentText(160) }).strict(),
    featured: z.object({ body: contentText(500), eyebrow: contentText(80), heading: contentText(160) }).strict(),
    newArrivals: z.object({ body: contentText(500), eyebrow: contentText(80), heading: contentText(160) }).strict(),
  }).strict(),
  trustItems: z.array(z.object({ body: contentText(240), title: contentText(100) }).strict()).min(1).max(4),
}).strict();
export type StorefrontContent = z.infer<typeof storefrontContentSchema>;
export const DEFAULT_STOREFRONT_CONTENT: StorefrontContent = {
  announcement: { enabled: true, text: "Jewellery, considered in every detail." },
  collections: { body: "Distinct worlds, united by lasting detail.", eyebrow: "Signature stories", heading: "Explore the collections." },
  footerDescription: "Jewellery selected with intention.",
  hero: { body: "A considered home for jewellery selected with intention.", eyebrow: "The jewellery atelier", heading: "Modern jewellery, thoughtfully composed.", primaryCtaLabel: "Explore collections", primaryCtaPath: "/collections", secondaryCtaLabel: "Search every piece", secondaryCtaPath: "/search" },
  productSections: { bestSellers: { body: "Enduring favourites for every day.", eyebrow: "Most loved", heading: "Best sellers." }, featured: { body: "A house selection chosen for balance and character.", eyebrow: "The edit", heading: "Featured pieces." }, newArrivals: { body: "Fresh forms newly added to the atelier.", eyebrow: "Just arrived", heading: "New arrivals." } },
  trustItems: [{ body: "Details presented with clarity and care.", title: "Considered craft" }, { body: "A reassuring journey from order to arrival.", title: "Attentive delivery" }, { body: "Direct support when guidance helps.", title: "Personal service" }],
};

export const reportRecipientsSchema = z.array(z.email().max(254)).max(20);
export const brandSeoSchema = z.object({
  description: z.string().trim().min(1).max(320),
  ogImageUrl: httpUrlSchema.max(2_048).optional(),
  title: z.string().trim().min(1).max(160),
}).strict();
export type BrandSeo = z.infer<typeof brandSeoSchema>;

export const privateBrandSettingsInputSchema = z.object({
  contact: brandContactSchema,
  faviconUrl: httpUrlSchema.max(2_048).optional(),
  features: brandFeatureFlagsSchema,
  legalName: z.string().trim().min(1).max(160),
  logoUrl: httpUrlSchema.max(2_048).optional(),
  name: z.string().trim().min(1).max(120),
  reportRecipients: reportRecipientsSchema,
  seo: brandSeoSchema,
  tagline: z.string().trim().min(1).max(180),
  theme: brandThemeSchema,
  timezone: z.string().trim().refine((value) => {
    try { Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
  }, "Timezone must be a valid IANA timezone."),
}).strict();
export type PrivateBrandSettingsInput = z.infer<typeof privateBrandSettingsInputSchema>;

export const privateBrandSettingsSchema = privateBrandSettingsInputSchema.extend({ brandId: z.string().regex(/^[a-f\d]{24}$/i) }).strict();
export type PrivateBrandSettings = z.infer<typeof privateBrandSettingsSchema>;

export const brandConfigurationDocumentSchema = z.object({
  content: storefrontContentSchema,
  settings: privateBrandSettingsInputSchema,
  version: z.literal(1),
}).strict();
export type BrandConfigurationDocument = z.infer<typeof brandConfigurationDocumentSchema>;

export const publicBrandConfigSchema = z
  .object({
    brandId: z.string().trim().min(1).max(100),
    contact: brandContactSchema,
    content: storefrontContentSchema,
    currency: z.literal("INR"),
    faviconUrl: httpUrlSchema.optional(),
    features: brandFeatureFlagsSchema,
    legalName: z.string().trim().min(1).max(160).optional(),
    locale: z.literal("en-IN"),
    logoUrl: httpUrlSchema.optional(),
    name: z.string().trim().min(1).max(120),
    seo: brandSeoSchema.optional(),
    tagline: z.string().trim().min(1).max(180).optional(),
    theme: brandThemeSchema,
    timezone: z.string().trim().min(1).max(100),
  })
  .strict();
export type BrandConfig = z.infer<typeof publicBrandConfigSchema>;

export const publicStorefrontConfigSchema = z
  .object({
    brand: publicBrandConfigSchema,
    demoMode: z.boolean(),
    merchandising: publicStorefrontMerchandisingSchema,
    paymentMode: z.enum(["demo", "razorpay_test"]),
  })
  .strict();
export type PublicStorefrontConfig = z.infer<
  typeof publicStorefrontConfigSchema
>;
