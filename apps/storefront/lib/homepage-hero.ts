import type {
  BrandConfig,
  HeroSlideConfiguration,
} from "@jewellery/config";
import type {
  PublicCollectionSummary,
  PublicProductCard,
} from "@jewellery/contracts";

export type HomepageHeroSlide = Readonly<{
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

export type HomepageHeroInput = Readonly<{
  bestSellers: readonly PublicProductCard[];
  brand: BrandConfig;
  collections: readonly PublicCollectionSummary[];
  featuredProducts: readonly PublicProductCard[];
  newArrivals: readonly PublicProductCard[];
}>;

const MAXIMUM_SLIDES = 4;

export function createHomepageHeroSlides({
  bestSellers,
  brand,
  collections,
  featuredProducts,
  newArrivals,
}: HomepageHeroInput): readonly HomepageHeroSlide[] {
  const slides: HomepageHeroSlide[] = [];
  const leadCollection = collections.find(
    (collection) => collection.heroImageUrl !== undefined,
  );
  const firstProduct = [
    ...bestSellers,
    ...newArrivals,
    ...featuredProducts,
  ][0];

  const addSlide = (slide: HomepageHeroSlide) => {
    const repeatsIdentity = slides.some((item) => item.id === slide.id);
    const repeatsImage =
      slide.image !== undefined &&
      slides.some((item) => item.image === slide.image);

    if (!repeatsIdentity && !repeatsImage && slides.length < MAXIMUM_SLIDES) {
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
    product: PublicProductCard,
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

export function resolveHomepageHeroSlides(
  input: HomepageHeroInput,
  configuration: Readonly<{
    enabled: boolean;
    slides: readonly HeroSlideConfiguration[];
  }>,
): readonly HomepageHeroSlide[] {
  if (!configuration.enabled) return [];
  if (configuration.slides.length === 0) return createHomepageHeroSlides(input);

  return [...configuration.slides]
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
      ...(slide.heading === undefined ? {} : { title: slide.heading }),
    }));
}
