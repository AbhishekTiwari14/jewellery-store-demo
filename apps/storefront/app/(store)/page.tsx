import { productListQuerySchema } from "@jewellery/contracts";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { CollectionCard } from "../../components/catalogue/collection-card";
import { ProductSection } from "../../components/catalogue/product-section";
import { HeroCarousel } from "../../components/home/hero-carousel";
import { PromotionalBannerSlot } from "../../components/home/promotional-banner-slot";
import { ArrowIcon } from "../../components/icons";
import {
  Container,
  Eyebrow,
  Heading,
  Section,
  Text,
} from "../../components/ui/primitives";
import { getCollections, getProducts } from "../../lib/catalogue";
import { resolveFeaturedItems } from "../../lib/homepage-featured";
import { resolveHomepageHeroSlides } from "../../lib/homepage-hero";
import { getStorefrontConfig } from "../../lib/storefront-config";

const sectionPlacements = {
  best_sellers: "after_best_sellers",
  featured_collections: "after_featured_collections",
  featured_products: "after_featured_products",
  new_arrivals: "after_new_arrivals",
} as const;

const featuredQuery = productListQuerySchema.parse({
  featured: "true",
  pageSize: "4",
});
const bestSellerQuery = productListQuerySchema.parse({
  badge: "Bestseller",
  pageSize: "4",
});
const newArrivalQuery = productListQuerySchema.parse({
  badge: "New",
  pageSize: "4",
  sort: "newest",
});

export default async function StorefrontHome() {
  const [storefront, collections, featured, bestSellers, newArrivals] =
    await Promise.all([
      getStorefrontConfig(),
      getCollections(),
      getProducts(featuredQuery),
      getProducts(bestSellerQuery),
      getProducts(newArrivalQuery),
    ]);
  const { brand, demoMode, merchandising } = storefront;
  const featuredProductIds = merchandising.featuredMerchandising.productIds;
  const selectedProducts = featuredProductIds.length === 0
    ? []
    : (await getProducts(productListQuerySchema.parse({
        ids: featuredProductIds.join(","),
        pageSize: String(featuredProductIds.length),
      }))).items;
  const featuredProducts = resolveFeaturedItems(
    featuredProductIds,
    selectedProducts,
    (product) => product.productId,
    featured.items,
  );
  const featuredCollections = resolveFeaturedItems(
    merchandising.featuredMerchandising.collectionIds,
    collections.items,
    (collection) => collection.collectionId,
    collections.items.filter((collection) => collection.isFeatured).slice(0, 4),
  );
  const heroSlides = resolveHomepageHeroSlides(
    {
      bestSellers: bestSellers.items,
      brand,
      collections: collections.items,
      featuredProducts: featured.items,
      newArrivals: newArrivals.items,
    },
    merchandising.heroCarousel,
  );
  const sections: Record<keyof typeof sectionPlacements, ReactNode> = {
    featured_collections:
      featuredCollections.length === 0 ? null : (
        <Section className="collection-feature">
          <Container>
            <div className="catalogue-section__heading">
              <div>
                <Eyebrow>{brand.content.collections.eyebrow}</Eyebrow>
                <Heading>{brand.content.collections.heading}</Heading>
                <Text>{brand.content.collections.body}</Text>
              </div>
              <Link className="text-link" href="/collections">
                View all collections
                <ArrowIcon className="button__icon" />
              </Link>
            </div>
            <div className="collection-grid">
              {featuredCollections.map((collection, index) => (
                <CollectionCard
                  collection={collection}
                  key={collection.collectionId}
                  priority={index < 2}
                />
              ))}
            </div>
          </Container>
        </Section>
      ),
    featured_products: (
      <ProductSection
        brand={brand}
        eyebrow={brand.content.productSections.featured.eyebrow}
        href="/search?featured=true"
        products={featuredProducts}
        text={brand.content.productSections.featured.body}
        title={brand.content.productSections.featured.heading}
      />
    ),
    best_sellers: (
      <ProductSection
        brand={brand}
        eyebrow={brand.content.productSections.bestSellers.eyebrow}
        href="/search?badge=Bestseller"
        products={bestSellers.items}
        text={brand.content.productSections.bestSellers.body}
        title={brand.content.productSections.bestSellers.heading}
      />
    ),
    new_arrivals: (
      <ProductSection
        brand={brand}
        eyebrow={brand.content.productSections.newArrivals.eyebrow}
        href="/search?badge=New&sort=newest"
        products={newArrivals.items}
        text={brand.content.productSections.newArrivals.body}
        title={brand.content.productSections.newArrivals.heading}
      />
    ),
  };
  const orderedSections = [...merchandising.homepageSections].sort(
    (left, right) =>
      left.order - right.order || left.id.localeCompare(right.id),
  );

  return (
    <>
      <HeroCarousel
        autoplay={merchandising.heroCarousel.autoplay}
        demoMode={demoMode}
        intervalMs={merchandising.heroCarousel.intervalMs}
        slides={heroSlides}
      />
      <PromotionalBannerSlot
        banners={merchandising.promotionalBanners}
        placement="after_hero"
      />
      {orderedSections.map((section) => (
        <Fragment key={section.id}>
          {section.enabled ? sections[section.id] : null}
          <PromotionalBannerSlot
            banners={merchandising.promotionalBanners}
            placement={sectionPlacements[section.id]}
          />
        </Fragment>
      ))}
    </>
  );
}
