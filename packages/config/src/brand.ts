import { z } from "zod";

const hexColourSchema = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "Colour must be a six-digit hexadecimal value.");

const e164PhoneSchema = z
  .string()
  .regex(/^\+[1-9]\d{7,14}$/, "Phone number must use E.164 format.");

export const brandThemeSchema = z
  .object({
    accentColour: hexColourSchema,
    backgroundColour: hexColourSchema,
    bodyFontFamily: z.string().trim().min(1).max(80),
    headingFontFamily: z.string().trim().min(1).max(80),
    primaryColour: hexColourSchema,
    secondaryColour: hexColourSchema,
    textColour: hexColourSchema,
  })
  .strict();
export type BrandTheme = z.infer<typeof brandThemeSchema>;

export const brandContactSchema = z
  .object({
    email: z.string().trim().email().max(254),
    instagramUrl: z.string().url().optional(),
    phone: e164PhoneSchema,
    whatsappPhone: e164PhoneSchema.optional(),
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
export const privateBrandSettingsInputSchema = z.object({
  contact: brandContactSchema,
  features: brandFeatureFlagsSchema,
  legalName: z.string().trim().min(1).max(160),
  name: z.string().trim().min(1).max(120),
  reportRecipients: reportRecipientsSchema,
  tagline: z.string().trim().min(1).max(180),
  theme: brandThemeSchema,
  timezone: z.string().trim().refine((value) => {
    try { Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
  }, "Timezone must be a valid IANA timezone."),
}).strict();
export type PrivateBrandSettingsInput = z.infer<typeof privateBrandSettingsInputSchema>;

export const privateBrandSettingsSchema = privateBrandSettingsInputSchema.extend({ brandId: z.string().regex(/^[a-f\d]{24}$/i) }).strict();
export type PrivateBrandSettings = z.infer<typeof privateBrandSettingsSchema>;

export const publicBrandConfigSchema = z
  .object({
    brandId: z.string().trim().min(1).max(100),
    contact: brandContactSchema,
    content: storefrontContentSchema,
    currency: z.literal("INR"),
    faviconUrl: z.string().url().optional(),
    features: brandFeatureFlagsSchema,
    legalName: z.string().trim().min(1).max(160).optional(),
    locale: z.literal("en-IN"),
    logoUrl: z.string().url().optional(),
    name: z.string().trim().min(1).max(120),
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
  })
  .strict();
export type PublicStorefrontConfig = z.infer<
  typeof publicStorefrontConfigSchema
>;
