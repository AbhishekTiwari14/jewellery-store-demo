import {
  createDefaultHomepageHeroSlides,
  type BrandConfig,
  type DefaultHomepageHeroSlide,
  type HeroSlideConfiguration,
} from "@jewellery/config";
import type {
  PublicCollectionSummary,
  PublicProductCard,
} from "@jewellery/contracts";

export type HomepageHeroSlide = DefaultHomepageHeroSlide;

export type HomepageHeroInput = Readonly<{
  bestSellers: readonly PublicProductCard[];
  brand: BrandConfig;
  collections: readonly PublicCollectionSummary[];
  featuredProducts: readonly PublicProductCard[];
  newArrivals: readonly PublicProductCard[];
}>;

export function createHomepageHeroSlides(
  input: HomepageHeroInput,
): readonly HomepageHeroSlide[] {
  return createDefaultHomepageHeroSlides(input);
}

export function resolveHomepageHeroSlides(
  input: HomepageHeroInput,
  configuration: Readonly<{
    enabled: boolean;
    slides: readonly HeroSlideConfiguration[];
  }>,
): readonly HomepageHeroSlide[] {
  if (!configuration.enabled) return [];

  const configuredSlides = [...configuration.slides]
    .filter((slide) => slide.enabled)
    .sort(
      (left, right) =>
        left.order - right.order || left.id.localeCompare(right.id),
    )
    .map((slide) => ({
      alt: slide.alt,
      ...(slide.ctaLabel === undefined ? {} : { ctaLabel: slide.ctaLabel }),
      ...(slide.description === undefined
        ? {}
        : { description: slide.description }),
      ...(slide.eyebrow === undefined ? {} : { eyebrow: slide.eyebrow }),
      ...(slide.href === undefined ? {} : { href: slide.href }),
      id: slide.id,
      image: slide.desktopImage,
      ...(slide.mobileImage === undefined
        ? {}
        : { mobileImage: slide.mobileImage }),
      ...(slide.secondaryCtaLabel === undefined
        ? {}
        : { secondaryCtaLabel: slide.secondaryCtaLabel }),
      ...(slide.secondaryHref === undefined
        ? {}
        : { secondaryHref: slide.secondaryHref }),
      ...(slide.heading === undefined ? {} : { title: slide.heading }),
    }));

  return configuredSlides.length === 0
    ? createHomepageHeroSlides(input)
    : configuredSlides;
}
