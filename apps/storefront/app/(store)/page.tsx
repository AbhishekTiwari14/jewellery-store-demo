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
            <Eyebrow>The new jewellery atelier</Eyebrow>
            <Heading as="h1">{brand.name}</Heading>
            <Text>
              {brand.tagline ??
                "A considered home for jewellery selected with intention."}
            </Text>
            <div className="hero__actions">
              <ButtonLink
                href={
                  heroCollection === undefined
                    ? "/collections"
                    : `/collections/${heroCollection.slug}`
                }
              >
                Explore the collection
                <ArrowIcon className="button__icon" />
              </ButtonLink>
              <ButtonLink href="/search" variant="text">
                Search every piece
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
                <Eyebrow>Signature stories</Eyebrow>
                <Heading>Explore the collections.</Heading>
                <Text>
                  Distinct worlds, united by thoughtful proportion and an eye
                  for lasting detail.
                </Text>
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
        eyebrow="The edit"
        href="/search?featured=true"
        products={featured.items}
        text="A house selection of silhouettes chosen for their balance, light and character."
        title="Featured pieces."
      />
      <ProductSection
        brand={brand}
        eyebrow="Most loved"
        href="/search?badge=Bestseller"
        products={bestSellers.items}
        text="Enduring favourites that return to the jewellery box day after day."
        title="Best sellers."
      />
      <ProductSection
        brand={brand}
        eyebrow="Just arrived"
        href="/search?badge=New&sort=newest"
        products={newArrivals.items}
        text="Fresh forms and finishes, newly added to the atelier."
        title="New arrivals."
      />
    </>
  );
}
