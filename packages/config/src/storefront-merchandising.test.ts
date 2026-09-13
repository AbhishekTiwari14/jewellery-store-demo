import { describe, expect, it } from "vitest";

import {
  MAXIMUM_HERO_SLIDES,
  createDefaultStorefrontMerchandising,
  normalizeStorefrontMerchandising,
  parseStoredStorefrontMerchandising,
  storefrontMerchandisingSchema,
} from "./storefront-merchandising.js";

const defaults = {
  announcement: { enabled: true, text: "Complimentary insured delivery." },
  contact: {
    email: "care@example.test",
    phone: "+919000000001",
    whatsappPhone: "+919000000002",
  },
} as const;

describe("storefront merchandising configuration", () => {
  it("accepts only safe WhatsApp product template variables and valid numbers", () => {
    const defaultsConfig = createDefaultStorefrontMerchandising(defaults);
    expect(storefrontMerchandisingSchema.safeParse({ ...defaultsConfig, floatingContact: { contact: "+919876543210", defaultMessage: "Hi {{productName}} {{productUrl}}", enabled: true, type: "whatsapp" } }).success).toBe(true);
    expect(storefrontMerchandisingSchema.safeParse({ ...defaultsConfig, floatingContact: { contact: "9876543210", enabled: true, type: "whatsapp" } }).success).toBe(false);
    expect(storefrontMerchandisingSchema.safeParse({ ...defaultsConfig, floatingContact: { contact: "+919876543210", defaultMessage: "Hi {{unsafe}}", enabled: true, type: "whatsapp" } }).success).toBe(false);
  });
  it("creates complete defaults that preserve the current dynamic hero", () => {
    const configuration = createDefaultStorefrontMerchandising(defaults);

    expect(configuration).toMatchObject({
      announcementBar: {
        enabled: true,
        scrolling: false,
        text: defaults.announcement.text,
      },
      heroCarousel: {
        autoplay: true,
        enabled: true,
        intervalMs: 6_000,
        slides: [],
      },
      storeMode: "normal",
    });
    expect(configuration.homepageSections.map((section) => section.id)).toEqual([
      "featured_collections",
      "featured_products",
      "best_sellers",
      "new_arrivals",
    ]);
  });

  it("normalizes stable ordering and restores omitted known sections", () => {
    const base = createDefaultStorefrontMerchandising(defaults);
    const normalized = normalizeStorefrontMerchandising(
      {
        ...base,
        heroCarousel: {
          ...base.heroCarousel,
          slides: [
            {
              alt: "Second campaign",
              desktopImage: "https://images.example.test/second.jpg",
              enabled: true,
              id: "second",
              order: 20,
            },
            {
              alt: "First campaign",
              desktopImage: "https://images.example.test/first.jpg",
              enabled: true,
              id: "first",
              order: 2,
            },
          ],
        },
        homepageSections: [
          { enabled: false, id: "best_sellers", order: 0 },
        ],
      },
      defaults,
    );

    expect(normalized.heroCarousel.slides.map(({ id, order }) => ({ id, order })))
      .toEqual([
        { id: "first", order: 0 },
        { id: "second", order: 1 },
      ]);
    expect(normalized.homepageSections).toHaveLength(4);
    expect(normalized.homepageSections[0]).toMatchObject({
      enabled: false,
      id: "best_sellers",
      order: 0,
    });
  });

  it("normalizes duplicate and gapped section and banner order values", () => {
    const base = createDefaultStorefrontMerchandising(defaults);
    const normalized = normalizeStorefrontMerchandising(
      {
        ...base,
        homepageSections: [
          { enabled: true, id: "new_arrivals", order: 90 },
          { enabled: false, id: "best_sellers", order: 2 },
          { enabled: true, id: "featured_products", order: 2 },
          { enabled: true, id: "featured_collections", order: 18 },
        ],
        promotionalBanners: [
          {
            alt: "Second alphabetically",
            desktopImage: "https://images.example.test/z.jpg",
            enabled: true,
            id: "z-banner",
            order: 8,
            placement: "after_hero",
          },
          {
            alt: "First alphabetically",
            desktopImage: "https://images.example.test/a.jpg",
            enabled: true,
            id: "a-banner",
            order: 8,
            placement: "after_hero",
          },
        ],
      },
      defaults,
    );

    expect(normalized.homepageSections.map(({ id, order }) => ({ id, order })))
      .toEqual([
        { id: "best_sellers", order: 0 },
        { id: "featured_products", order: 1 },
        { id: "featured_collections", order: 2 },
        { id: "new_arrivals", order: 3 },
      ]);
    expect(normalized.promotionalBanners.map(({ id, order }) => ({ id, order })))
      .toEqual([
        { id: "a-banner", order: 0 },
        { id: "z-banner", order: 1 },
      ]);
  });

  it("ignores stale stored section IDs without weakening write validation", () => {
    const base = createDefaultStorefrontMerchandising(defaults);
    const stored = {
      ...base,
      homepageSections: [
        { enabled: false, id: "retired_campaign_grid", order: 0 },
        { enabled: false, id: "best_sellers", order: 1 },
      ],
    };

    expect(parseStoredStorefrontMerchandising(stored).homepageSections).toEqual([
      { enabled: false, id: "best_sellers", order: 1 },
    ]);
    expect(storefrontMerchandisingSchema.safeParse(stored).success).toBe(false);
  });

  it("rejects duplicate slide IDs, unknown sections and invalid enums", () => {
    const base = createDefaultStorefrontMerchandising(defaults);
    const slide = {
      alt: "Campaign",
      desktopImage: "https://images.example.test/campaign.jpg",
      enabled: true,
      id: "campaign",
      order: 0,
    } as const;

    expect(
      storefrontMerchandisingSchema.safeParse({
        ...base,
        heroCarousel: { ...base.heroCarousel, slides: [slide, slide] },
      }).success,
    ).toBe(false);
    expect(
      storefrontMerchandisingSchema.safeParse({
        ...base,
        homepageSections: [
          { enabled: true, id: "unknown_section", order: 0 },
        ],
      }).success,
    ).toBe(false);
    expect(
      storefrontMerchandisingSchema.safeParse({
        ...base,
        storeMode: "live_payments",
      }).success,
    ).toBe(false);
  });

  it("rejects featured references duplicated with different ObjectId casing and normalizes saved IDs", () => {
    const base = createDefaultStorefrontMerchandising(defaults);
    const upper = "65A000000000000000000011";
    const lower = upper.toLowerCase();
    expect(storefrontMerchandisingSchema.safeParse({
      ...base,
      featuredMerchandising: { collectionIds: [], productIds: [upper, lower] },
    }).success).toBe(false);
    expect(normalizeStorefrontMerchandising({
      ...base,
      featuredMerchandising: { collectionIds: [upper], productIds: [upper] },
    }, defaults).featuredMerchandising).toEqual({ collectionIds: [lower], productIds: [lower] });
  });

  it("rejects duplicate banner IDs and non-allowlisted placements", () => {
    const base = createDefaultStorefrontMerchandising(defaults);
    const banner = {
      alt: "Campaign",
      desktopImage: "https://images.example.test/campaign.jpg",
      enabled: true,
      id: "campaign",
      order: 0,
      placement: "after_hero",
    } as const;

    expect(
      storefrontMerchandisingSchema.safeParse({
        ...base,
        promotionalBanners: [banner, banner],
      }).success,
    ).toBe(false);
    expect(
      storefrontMerchandisingSchema.safeParse({
        ...base,
        promotionalBanners: [
          { ...banner, placement: "before_arbitrary_selector" },
        ],
      }).success,
    ).toBe(false);
  });

  it("caps the carousel at six slides and validates paired CTA fields", () => {
    const base = createDefaultStorefrontMerchandising(defaults);
    const slide = (index: number) => ({
      alt: `Campaign ${index}`,
      desktopImage: `https://images.example.test/campaign-${index}.jpg`,
      enabled: true,
      id: `campaign-${index}`,
      order: index,
    });

    expect(
      storefrontMerchandisingSchema.safeParse({
        ...base,
        heroCarousel: {
          ...base.heroCarousel,
          slides: Array.from({ length: MAXIMUM_HERO_SLIDES }, (_, index) =>
            slide(index),
          ),
        },
      }).success,
    ).toBe(true);
    expect(
      storefrontMerchandisingSchema.safeParse({
        ...base,
        heroCarousel: {
          ...base.heroCarousel,
          slides: Array.from(
            { length: MAXIMUM_HERO_SLIDES + 1 },
            (_, index) => slide(index),
          ),
        },
      }).success,
    ).toBe(false);
    expect(
      storefrontMerchandisingSchema.safeParse({
        ...base,
        heroCarousel: {
          ...base.heroCarousel,
          slides: [
            {
              ...slide(0),
              ctaLabel: "Shop",
            },
          ],
        },
      }).success,
    ).toBe(false);
  });

  it("allows only known internal storefront destinations", () => {
    const base = createDefaultStorefrontMerchandising(defaults);
    const candidate = (href: string) => ({
      ...base,
      heroCarousel: {
        ...base.heroCarousel,
        slides: [
          {
            alt: "Campaign",
            ctaLabel: "Shop",
            desktopImage: "https://images.example.test/campaign.jpg",
            enabled: true,
            href,
            id: "campaign",
            order: 0,
          },
        ],
      },
    });

    expect(
      storefrontMerchandisingSchema.safeParse(
        candidate("/products/moonstone-ring"),
      ).success,
    ).toBe(true);
    expect(
      storefrontMerchandisingSchema.safeParse(
        candidate("/search?featured=true"),
      ).success,
    ).toBe(true);
    expect(
      storefrontMerchandisingSchema.safeParse(
        candidate("/search?collection=rings&minPricePaise=10000&maxPricePaise=500000"),
      ).success,
    ).toBe(true);
    expect(
      storefrontMerchandisingSchema.safeParse(candidate("/search?minPrice=10000")),
    ).toMatchObject({ success: false });
    expect(
      storefrontMerchandisingSchema.safeParse(
        candidate("https://malicious.example/checkout"),
      ).success,
    ).toBe(false);
    expect(
      storefrontMerchandisingSchema.safeParse(candidate("/admin")),
    ).toMatchObject({ success: false });
  });
});
