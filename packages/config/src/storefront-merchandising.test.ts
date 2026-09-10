import { describe, expect, it } from "vitest";

import {
  MAXIMUM_HERO_SLIDES,
  createDefaultStorefrontMerchandising,
  normalizeStorefrontMerchandising,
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
        candidate("https://malicious.example/checkout"),
      ).success,
    ).toBe(false);
    expect(
      storefrontMerchandisingSchema.safeParse(candidate("/admin")),
    ).toMatchObject({ success: false });
  });
});
