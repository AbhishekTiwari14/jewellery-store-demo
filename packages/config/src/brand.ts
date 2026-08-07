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

export const publicBrandConfigSchema = z
  .object({
    brandId: z.string().trim().min(1).max(100),
    contact: brandContactSchema,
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
