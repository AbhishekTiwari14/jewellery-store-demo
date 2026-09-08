import { productListQuerySchema } from "@jewellery/contracts";
import Link from "next/link";

import { CollectionCard } from "../../components/catalogue/collection-card";
import { ProductSection } from "../../components/catalogue/product-section";
import { HeroCarousel } from "../../components/home/hero-carousel";
import { ArrowIcon } from "../../components/icons";
import {
  Container,
  Eyebrow,
  Heading,
  Section,
  Text,
} from "../../components/ui/primitives";
import { getCollections, getProducts } from "../../lib/catalogue";
import { resolveHomepageHeroSlides } from "../../lib/homepage-hero";
import { getStorefrontConfig } from "../../lib/storefront-config";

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
  const featuredCollections = collections.items
    .filter((collection) => collection.isFeatured)
    .slice(0, 4);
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

  return (
    <>
      <HeroCarousel
        autoplay={merchandising.heroCarousel.autoplay}
        demoMode={demoMode}
        intervalMs={merchandising.heroCarousel.intervalMs}
        slides={heroSlides}
      />

      {featuredCollections.length === 0 ? null : (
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
      )}

      <ProductSection
        brand={brand}
        eyebrow={brand.content.productSections.featured.eyebrow}
        href="/search?featured=true"
        products={featured.items}
        text={brand.content.productSections.featured.body}
        title={brand.content.productSections.featured.heading}
      />
      <ProductSection
        brand={brand}
        eyebrow={brand.content.productSections.bestSellers.eyebrow}
        href="/search?badge=Bestseller"
        products={bestSellers.items}
        text={brand.content.productSections.bestSellers.body}
        title={brand.content.productSections.bestSellers.heading}
      />
      <ProductSection
        brand={brand}
        eyebrow={brand.content.productSections.newArrivals.eyebrow}
        href="/search?badge=New&sort=newest"
        products={newArrivals.items}
        text={brand.content.productSections.newArrivals.body}
        title={brand.content.productSections.newArrivals.heading}
      />
    </>
  );
}
