import { describe, expect, it } from "vitest";

import { brandFixture } from "../test/brand-fixture";
import {
  collectionFixture,
  productCardFixture,
} from "../test/catalogue-fixture";
import { createHomepageHeroSlides } from "./homepage-hero";

describe("homepage hero slides", () => {
  it("builds a four-slide editorial sequence from existing public routes", () => {
    const secondCollection = {
      ...collectionFixture,
      collectionId: "65a000000000000000000003",
      heroImageUrl: "https://images.example.test/second-collection.jpg",
      name: "Quiet Geometry",
      slug: "quiet-geometry",
    };
    const bestSeller = {
      ...productCardFixture,
      media: {
        ...productCardFixture.media,
        url: "https://images.example.test/best-seller.jpg",
      },
      productId: "65a000000000000000000004",
      slug: "signature-ring",
    };
    const newArrival = {
      ...productCardFixture,
      media: {
        ...productCardFixture.media,
        url: "https://images.example.test/new-arrival.jpg",
      },
      productId: "65a000000000000000000005",
      slug: "new-chain",
    };

    const slides = createHomepageHeroSlides({
      bestSellers: [bestSeller],
      brand: brandFixture,
      collections: [collectionFixture, secondCollection],
      featuredProducts: [],
      newArrivals: [newArrival],
    });

    expect(slides).toHaveLength(4);
    expect(slides.map((slide) => slide.href)).toEqual([
      brandFixture.content.hero.primaryCtaPath,
      "/products/signature-ring",
      "/collections/quiet-geometry",
      "/products/new-chain",
    ]);
    expect(slides[0]?.secondaryHref).toBe(
      brandFixture.content.hero.secondaryCtaPath,
    );
  });

  it("avoids duplicate imagery and falls back to other fetched products", () => {
    const duplicateArrival = {
      ...productCardFixture,
      media: {
        ...productCardFixture.media,
        url:
          collectionFixture.heroImageUrl ??
          "https://images.example.test/collection.jpg",
      },
      productId: "65a000000000000000000006",
      slug: "duplicate-image-piece",
    };
    const featuredFallback = {
      ...productCardFixture,
      media: {
        ...productCardFixture.media,
        url: "https://images.example.test/featured-fallback.jpg",
      },
      productId: "65a000000000000000000007",
      slug: "featured-fallback",
    };

    const slides = createHomepageHeroSlides({
      bestSellers: [],
      brand: brandFixture,
      collections: [collectionFixture],
      featuredProducts: [featuredFallback],
      newArrivals: [duplicateArrival],
    });

    expect(slides.map((slide) => slide.href)).toEqual([
      brandFixture.content.hero.primaryCtaPath,
      "/products/featured-fallback",
    ]);
    expect(new Set(slides.map((slide) => slide.image)).size).toBe(slides.length);
  });
});
