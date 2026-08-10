import { productListQuerySchema } from "@jewellery/contracts";
import Link from "next/link";

import { CollectionCard } from "../../components/catalogue/collection-card";
import { ProductImage } from "../../components/catalogue/product-image";
import { ProductSection } from "../../components/catalogue/product-section";
import { ArrowIcon } from "../../components/icons";
import {
  Badge,
  ButtonLink,
  Container,
  Eyebrow,
  Heading,
  Section,
  Text,
} from "../../components/ui/primitives";
import { getCollections, getProducts } from "../../lib/catalogue";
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
  const { brand, demoMode } = storefront;
  const heroCollection = collections.items[0];
  const featuredCollections = collections.items
    .filter((collection) => collection.isFeatured)
    .slice(0, 4);

  return (
    <>
      <Section className="catalogue-hero" id="atelier">
        <Container className="catalogue-hero__grid">
          <div className="catalogue-hero__copy">
            {demoMode ? <Badge tone="accent">Store preview</Badge> : null}
            <Eyebrow>{brand.content.hero.eyebrow}</Eyebrow>
            <Heading as="h1">{brand.content.hero.heading}</Heading>
            <Text>{brand.content.hero.body}</Text>
            <div className="hero__actions">
              <ButtonLink
                href={brand.content.hero.primaryCtaPath}
              >
                {brand.content.hero.primaryCtaLabel}
                <ArrowIcon className="button__icon" />
              </ButtonLink>
              <ButtonLink href={brand.content.hero.secondaryCtaPath} variant="text">
                {brand.content.hero.secondaryCtaLabel}
              </ButtonLink>
            </div>
          </div>

          <div className="catalogue-hero__visual">
            {heroCollection?.heroImageUrl === undefined ? (
              <div aria-hidden="true" className="catalogue-hero__placeholder" />
            ) : (
              <ProductImage
                alt={`${heroCollection.name} collection`}
                className="catalogue-hero__image"
                eager
                url={heroCollection.heroImageUrl}
              />
            )}
            {heroCollection === undefined ? null : (
              <Link
                className="catalogue-hero__caption"
                href={`/collections/${heroCollection.slug}`}
              >
                <span>{heroCollection.name}</span>
                <span>{heroCollection.productCount} pieces</span>
              </Link>
            )}
          </div>
        </Container>
      </Section>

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
