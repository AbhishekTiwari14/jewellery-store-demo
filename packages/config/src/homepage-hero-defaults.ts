import type { BrandConfig } from "./brand.js";

export type DefaultHomepageHeroSlide = Readonly<{
  alt: string;
  ctaLabel?: string;
  description?: string;
  eyebrow?: string;
  href?: string;
  id: string;
  image?: string;
  mobileImage?: string;
  secondaryCtaLabel?: string;
  secondaryHref?: string;
  title?: string;
}>;

export type DefaultHomepageHeroCollection = Readonly<{
  collectionId: string;
  description: string;
  heroImageUrl?: string | undefined;
  name: string;
  slug: string;
}>;

export type DefaultHomepageHeroProduct = Readonly<{
  media: Readonly<{ alt: string; url: string }>;
  name: string;
  productId: string;
  shortDescription: string;
  slug: string;
}>;

export type DefaultHomepageHeroInput = Readonly<{
  bestSellers: readonly DefaultHomepageHeroProduct[];
  brand: BrandConfig;
  collections: readonly DefaultHomepageHeroCollection[];
  featuredProducts: readonly DefaultHomepageHeroProduct[];
  newArrivals: readonly DefaultHomepageHeroProduct[];
}>;

const DEFAULT_HERO_SLIDE_COUNT = 4;

/**
 * Preserves the original catalogue-driven hero until an administrator saves
 * explicit slides. Both storefront and admin use this function so the default
 * presentation cannot drift between applications.
 */
export function createDefaultHomepageHeroSlides({
  bestSellers,
  brand,
  collections,
  featuredProducts,
  newArrivals,
}: DefaultHomepageHeroInput): readonly DefaultHomepageHeroSlide[] {
  const slides: DefaultHomepageHeroSlide[] = [];
  const leadCollection = collections.find(
    (collection) => collection.heroImageUrl !== undefined,
  );
  const firstProduct = [
    ...bestSellers,
    ...newArrivals,
    ...featuredProducts,
  ][0];

  const addSlide = (slide: DefaultHomepageHeroSlide) => {
    const repeatsIdentity = slides.some((item) => item.id === slide.id);
    const repeatsImage =
      slide.image !== undefined &&
      slides.some((item) => item.image === slide.image);

    if (
      !repeatsIdentity &&
      !repeatsImage &&
      slides.length < DEFAULT_HERO_SLIDE_COUNT
    ) {
      slides.push(slide);
    }
  };

  const leadImage = leadCollection?.heroImageUrl ?? firstProduct?.media.url;
  addSlide({
    alt:
      leadCollection === undefined
        ? `${brand.name} jewellery selection`
        : `${leadCollection.name} jewellery collection`,
    ctaLabel: brand.content.hero.primaryCtaLabel,
    description: brand.content.hero.body,
    eyebrow: brand.content.hero.eyebrow,
    href: brand.content.hero.primaryCtaPath,
    id: "brand-hero",
    ...(leadImage === undefined ? {} : { image: leadImage }),
    secondaryCtaLabel: brand.content.hero.secondaryCtaLabel,
    secondaryHref: brand.content.hero.secondaryCtaPath,
    title: brand.content.hero.heading,
  });

  const addProduct = (
    product: DefaultHomepageHeroProduct,
    eyebrow: string,
    ctaLabel: string,
  ) => {
    addSlide({
      alt: product.media.alt,
      ctaLabel,
      description: product.shortDescription,
      eyebrow,
      href: `/products/${product.slug}`,
      id: `product-${product.productId}`,
      image: product.media.url,
      title: product.name,
    });
  };

  const bestSeller = bestSellers[0];
  if (bestSeller !== undefined) {
    addProduct(
      bestSeller,
      brand.content.productSections.bestSellers.eyebrow,
      "View the piece",
    );
  }

  const featuredCollection = collections.find(
    (collection) =>
      collection.collectionId !== leadCollection?.collectionId &&
      collection.heroImageUrl !== undefined,
  );
  if (featuredCollection?.heroImageUrl !== undefined) {
    addSlide({
      alt: `${featuredCollection.name} jewellery collection`,
      ctaLabel: "Explore the collection",
      description: featuredCollection.description,
      eyebrow: brand.content.collections.eyebrow,
      href: `/collections/${featuredCollection.slug}`,
      id: `collection-${featuredCollection.collectionId}`,
      image: featuredCollection.heroImageUrl,
      title: featuredCollection.name,
    });
  }

  for (const product of newArrivals) {
    addProduct(
      product,
      brand.content.productSections.newArrivals.eyebrow,
      "Discover the arrival",
    );
  }

  for (const product of featuredProducts) {
    addProduct(
      product,
      brand.content.productSections.featured.eyebrow,
      "View the piece",
    );
  }

  for (const collection of collections) {
    if (collection.heroImageUrl !== undefined) {
      addSlide({
        alt: `${collection.name} jewellery collection`,
        ctaLabel: "Explore the collection",
        description: collection.description,
        eyebrow: brand.content.collections.eyebrow,
        href: `/collections/${collection.slug}`,
        id: `collection-${collection.collectionId}`,
        image: collection.heroImageUrl,
        title: collection.name,
      });
    }
  }

  return slides;
}
