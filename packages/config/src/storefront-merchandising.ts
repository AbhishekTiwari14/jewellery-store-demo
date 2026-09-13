import { z } from "zod";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Expected a MongoDB ObjectId.");
const stableIdSchema = z
  .string()
  .trim()
  .regex(
    /^[a-z0-9][a-z0-9_-]{0,63}$/,
    "IDs must contain only lowercase letters, numbers, underscores and hyphens.",
  );
const optionalText = (maximum: number) =>
  z.string().trim().min(1).max(maximum).optional();
const imageUrlSchema = z
  .url()
  .max(2_048)
  .refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.username === "" &&
      url.password === ""
    );
  }, "Image URLs must use HTTP or HTTPS without embedded credentials.");

export const MAXIMUM_HERO_SLIDES = 6;
export const MAXIMUM_PROMOTIONAL_BANNERS = 12;

const STATIC_STOREFRONT_PATHS = new Set([
  "/",
  "/cart",
  "/collections",
  "/search",
  "/track-order",
]);
const SEARCH_PARAMETERS = new Set([
  "badge",
  "category",
  "colour",
  "collection",
  "featured",
  "ids",
  "inStock",
  "material",
  "maxPricePaise",
  "minPricePaise",
  "page",
  "pageSize",
  "q",
  "sort",
]);
const SLUG_PATH = /^\/(?:collections|products)\/[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const storefrontHrefSchema = z
  .string()
  .trim()
  .min(1)
  .max(512)
  .superRefine((value, context) => {
    if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
      context.addIssue({
        code: "custom",
        message: "Storefront destinations must be safe internal paths.",
      });
      return;
    }

    const url = new URL(value, "https://storefront.invalid");
    if (url.origin !== "https://storefront.invalid" || url.hash !== "") {
      context.addIssue({
        code: "custom",
        message: "Storefront destinations must not contain an origin or fragment.",
      });
      return;
    }

    const isStaticPath = STATIC_STOREFRONT_PATHS.has(url.pathname);
    const isEntityPath = SLUG_PATH.test(url.pathname);
    if (!isStaticPath && !isEntityPath) {
      context.addIssue({
        code: "custom",
        message: "Storefront destination does not match an existing public route.",
      });
      return;
    }

    if (url.search !== "" && url.pathname !== "/search") {
      context.addIssue({
        code: "custom",
        message: "Only the search destination may contain query parameters.",
      });
      return;
    }

    for (const key of url.searchParams.keys()) {
      if (!SEARCH_PARAMETERS.has(key)) {
        context.addIssue({
          code: "custom",
          message: `Search parameter ${key} is not supported.`,
        });
      }
    }
  });

export const STOREFRONT_HOME_SECTION_IDS = [
  "featured_collections",
  "featured_products",
  "best_sellers",
  "new_arrivals",
] as const;
export const storefrontHomeSectionIdSchema = z.enum(
  STOREFRONT_HOME_SECTION_IDS,
);

export const STOREFRONT_BANNER_PLACEMENTS = [
  "after_hero",
  "after_featured_collections",
  "after_featured_products",
  "after_best_sellers",
  "after_new_arrivals",
] as const;
export const storefrontBannerPlacementSchema = z.enum(
  STOREFRONT_BANNER_PLACEMENTS,
);

export const STOREFRONT_STORE_MODES = [
  "normal",
  "catalogue",
  "orders_paused",
] as const;
export const storefrontStoreModeSchema = z.enum(STOREFRONT_STORE_MODES);

export const STOREFRONT_POPUP_FREQUENCIES = [
  "always",
  "once_per_session",
  "once_per_day",
] as const;
export const storefrontPopupFrequencySchema = z.enum(
  STOREFRONT_POPUP_FREQUENCIES,
);

export const heroSlideSchema = z
  .object({
    alt: z.string().trim().min(1).max(240),
    ctaLabel: optionalText(80),
    description: optionalText(500),
    desktopImage: imageUrlSchema,
    enabled: z.boolean(),
    eyebrow: optionalText(80),
    heading: optionalText(180),
    href: storefrontHrefSchema.optional(),
    id: stableIdSchema,
    mobileImage: imageUrlSchema.optional(),
    order: z.number().int().min(0).max(999),
    secondaryCtaLabel: optionalText(80),
    secondaryHref: storefrontHrefSchema.optional(),
  })
  .strict()
  .superRefine((slide, context) => {
    if ((slide.ctaLabel === undefined) !== (slide.href === undefined)) {
      context.addIssue({
        code: "custom",
        message: "CTA label and destination must be provided together.",
        path: slide.ctaLabel === undefined ? ["ctaLabel"] : ["href"],
      });
    }
    if (
      (slide.secondaryCtaLabel === undefined) !==
      (slide.secondaryHref === undefined)
    ) {
      context.addIssue({
        code: "custom",
        message:
          "Secondary CTA label and destination must be provided together.",
        path:
          slide.secondaryCtaLabel === undefined
            ? ["secondaryCtaLabel"]
            : ["secondaryHref"],
      });
    }
    if (
      slide.secondaryCtaLabel !== undefined &&
      (slide.ctaLabel === undefined || slide.href === undefined)
    ) {
      context.addIssue({
        code: "custom",
        message: "A secondary CTA requires a primary CTA.",
        path: ["secondaryCtaLabel"],
      });
    }
  });
export type HeroSlideConfiguration = z.infer<typeof heroSlideSchema>;

const heroCarouselSchema = z
  .object({
    autoplay: z.boolean(),
    enabled: z.boolean(),
    intervalMs: z.number().int().min(5_000).max(30_000),
    slides: z.array(heroSlideSchema).max(MAXIMUM_HERO_SLIDES),
  })
  .strict()
  .superRefine((carousel, context) => {
    const ids = new Set<string>();
    carousel.slides.forEach((slide, index) => {
      if (ids.has(slide.id)) {
        context.addIssue({
          code: "custom",
          message: "Hero slide IDs must be unique.",
          path: ["slides", index, "id"],
        });
      }
      ids.add(slide.id);
    });
  });

const announcementBarSchema = z
  .object({
    enabled: z.boolean(),
    href: storefrontHrefSchema.optional(),
    scrolling: z.boolean(),
    speedSeconds: z.number().int().min(5).max(120),
    text: z.string().trim().min(1).max(180),
  })
  .strict();

const promoPopupSchema = z
  .object({
    alt: optionalText(240),
    delayMs: z.number().int().min(0).max(60_000),
    enabled: z.boolean(),
    frequency: storefrontPopupFrequencySchema,
    href: storefrontHrefSchema.optional(),
    image: imageUrlSchema.optional(),
  })
  .strict()
  .superRefine((popup, context) => {
    if (popup.enabled && popup.image === undefined) {
      context.addIssue({
        code: "custom",
        message: "An enabled promotional popup requires an image.",
        path: ["image"],
      });
    }
  });

const homepageSectionSchema = z
  .object({
    enabled: z.boolean(),
    id: storefrontHomeSectionIdSchema,
    order: z.number().int().min(0).max(999),
  })
  .strict();

const promotionalBannerSchema = z
  .object({
    alt: z.string().trim().min(1).max(240),
    desktopImage: imageUrlSchema,
    enabled: z.boolean(),
    href: storefrontHrefSchema.optional(),
    id: stableIdSchema,
    mobileImage: imageUrlSchema.optional(),
    order: z.number().int().min(0).max(999),
    placement: storefrontBannerPlacementSchema,
  })
  .strict();
export type PromotionalBannerConfiguration = z.infer<
  typeof promotionalBannerSchema
>;
export type HomepageSectionConfiguration = z.infer<
  typeof homepageSectionSchema
>;
export type StorefrontBannerPlacement = z.infer<
  typeof storefrontBannerPlacementSchema
>;

const floatingContactSchema = z
  .object({
    contact: z.string().trim().min(1).max(254),
    defaultMessage: optionalText(500),
    enabled: z.boolean(),
    type: z.enum(["email", "phone", "whatsapp"]),
  })
  .strict()
  .superRefine((contact, context) => {
    const valid =
      contact.type === "email"
        ? z.email().safeParse(contact.contact).success
        : /^\+[1-9]\d{7,14}$/.test(contact.contact);
    if (!valid) {
      context.addIssue({
        code: "custom",
        message:
          contact.type === "email"
            ? "Email contact must be valid."
            : "Phone contacts must use E.164 format.",
        path: ["contact"],
      });
    }
    if (contact.type !== "whatsapp" && contact.defaultMessage !== undefined) {
      context.addIssue({
        code: "custom",
        message: "Default messages are supported only for WhatsApp contacts.",
        path: ["defaultMessage"],
      });
    }
    if (contact.defaultMessage !== undefined) {
      const variables = contact.defaultMessage.match(/{{[^{}]*}}/g) ?? [];
      if (variables.some((variable) => variable !== "{{productName}}" && variable !== "{{productUrl}}") || /{{|}}/.test(contact.defaultMessage.replace(/{{(?:productName|productUrl)}}/g, ""))) {
        context.addIssue({
          code: "custom",
          message: "Only {{productName}} and {{productUrl}} template variables are supported.",
          path: ["defaultMessage"],
        });
      }
    }
  });

const storeNoticeSchema = z
  .object({
    enabled: z.boolean(),
    message: z.string().trim().max(240),
  })
  .strict()
  .superRefine((notice, context) => {
    if (notice.enabled && notice.message.length === 0) {
      context.addIssue({
        code: "custom",
        message: "An enabled store notice requires a message.",
        path: ["message"],
      });
    }
  });

function uniqueIds(
  values: readonly Readonly<{ id: string }>[] | readonly string[],
  context: z.RefinementCtx,
  path: string,
): void {
  const ids = values.map((value) =>
    typeof value === "string" ? value.toLowerCase() : value.id,
  );
  if (new Set(ids).size !== ids.length) {
    context.addIssue({
      code: "custom",
      message: `${path} must not contain duplicate IDs.`,
      path: [path],
    });
  }
}

export const storefrontMerchandisingSchema = z
  .object({
    announcementBar: announcementBarSchema,
    featuredMerchandising: z
      .object({
        collectionIds: z.array(objectIdSchema).max(12),
        productIds: z.array(objectIdSchema).max(24),
      })
      .strict(),
    floatingContact: floatingContactSchema,
    heroCarousel: heroCarouselSchema,
    homepageSections: z.array(homepageSectionSchema).max(
      STOREFRONT_HOME_SECTION_IDS.length,
    ),
    promoPopup: promoPopupSchema,
    promotionalBanners: z
      .array(promotionalBannerSchema)
      .max(MAXIMUM_PROMOTIONAL_BANNERS),
    storeMode: storefrontStoreModeSchema,
    storeNotice: storeNoticeSchema,
  })
  .strict()
  .superRefine((configuration, context) => {
    uniqueIds(configuration.homepageSections, context, "homepageSections");
    uniqueIds(configuration.promotionalBanners, context, "promotionalBanners");
    uniqueIds(
      configuration.featuredMerchandising.collectionIds,
      context,
      "collectionIds",
    );
    uniqueIds(
      configuration.featuredMerchandising.productIds,
      context,
      "productIds",
    );
  });
export type StorefrontMerchandising = z.infer<
  typeof storefrontMerchandisingSchema
>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Stored documents may outlive a homepage section that was removed from the
 * application allowlist. Ignore only those stale section entries while keeping
 * every other field under the same strict validation used for admin writes.
 */
export function parseStoredStorefrontMerchandising(
  value: unknown,
): StorefrontMerchandising {
  if (!isRecord(value) || !Array.isArray(value.homepageSections)) {
    return storefrontMerchandisingSchema.parse(value);
  }

  const allowedSectionIds = new Set<string>(STOREFRONT_HOME_SECTION_IDS);
  const homepageSections = value.homepageSections.filter(
    (section) =>
      !isRecord(section) ||
      typeof section.id !== "string" ||
      allowedSectionIds.has(section.id),
  );

  return storefrontMerchandisingSchema.parse({ ...value, homepageSections });
}

export const publicStorefrontMerchandisingSchema =
  storefrontMerchandisingSchema;
export type PublicStorefrontMerchandising = StorefrontMerchandising;

export const adminStorefrontConfigSchema = z
  .object({
    brandId: objectIdSchema,
    configuration: storefrontMerchandisingSchema,
    updatedAt: z.iso.datetime().nullable(),
    version: z.literal(1),
  })
  .strict();
export type AdminStorefrontConfig = z.infer<
  typeof adminStorefrontConfigSchema
>;

export type DefaultStorefrontMerchandisingInput = Readonly<{
  announcement: Readonly<{ enabled: boolean; text: string }>;
  contact: Readonly<{
    email: string;
    phone: string;
    whatsappPhone?: string | undefined;
  }>;
}>;

export function createDefaultStorefrontMerchandising({
  announcement,
  contact,
}: DefaultStorefrontMerchandisingInput): StorefrontMerchandising {
  return storefrontMerchandisingSchema.parse({
    announcementBar: {
      enabled: announcement.enabled,
      scrolling: false,
      speedSeconds: 30,
      text: announcement.text,
    },
    featuredMerchandising: { collectionIds: [], productIds: [] },
    floatingContact: {
      contact: contact.whatsappPhone ?? contact.phone,
      enabled: false,
      type: "whatsapp",
    },
    heroCarousel: {
      autoplay: true,
      enabled: true,
      intervalMs: 6_000,
      slides: [],
    },
    homepageSections: STOREFRONT_HOME_SECTION_IDS.map((id, order) => ({
      enabled: true,
      id,
      order,
    })),
    promoPopup: {
      delayMs: 4_000,
      enabled: false,
      frequency: "once_per_session",
    },
    promotionalBanners: [],
    storeMode: "normal",
    storeNotice: { enabled: false, message: "" },
  });
}

function ordered<T extends Readonly<{ id: string; order: number }>>(
  items: readonly T[],
): T[] {
  return [...items]
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
    .map((item, order) => ({ ...item, order }));
}

export function normalizeStorefrontMerchandising(
  configuration: StorefrontMerchandising | null | undefined,
  defaults: DefaultStorefrontMerchandisingInput,
): StorefrontMerchandising {
  const fallback = createDefaultStorefrontMerchandising(defaults);
  if (configuration === null || configuration === undefined) return fallback;

  const parsed = storefrontMerchandisingSchema.parse(configuration);
  const suppliedSections = new Map(
    parsed.homepageSections.map((section) => [section.id, section]),
  );
  const homepageSections = ordered(
    STOREFRONT_HOME_SECTION_IDS.map(
      (id, fallbackOrder) =>
        suppliedSections.get(id) ?? {
          enabled: true,
          id,
          order: parsed.homepageSections.length + fallbackOrder,
        },
    ),
  );

  return storefrontMerchandisingSchema.parse({
    ...parsed,
    featuredMerchandising: {
      collectionIds: [...new Set(parsed.featuredMerchandising.collectionIds.map((id) => id.toLowerCase()))],
      productIds: [...new Set(parsed.featuredMerchandising.productIds.map((id) => id.toLowerCase()))],
    },
    heroCarousel: {
      ...parsed.heroCarousel,
      slides: ordered(parsed.heroCarousel.slides),
    },
    homepageSections,
    promotionalBanners: ordered(parsed.promotionalBanners),
  });
}
