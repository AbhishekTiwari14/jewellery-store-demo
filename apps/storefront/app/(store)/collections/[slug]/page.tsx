import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CatalogueControls } from "../../../../components/catalogue/catalogue-controls";
import { CatalogueEmptyState } from "../../../../components/catalogue/catalogue-states";
import { CataloguePagination } from "../../../../components/catalogue/pagination";
import { ProductGrid } from "../../../../components/catalogue/product-grid";
import {
  Container,
  Eyebrow,
  Heading,
  Section,
  Text,
} from "../../../../components/ui/primitives";
import {
  getCollection,
  getProducts,
  parseCatalogueQuery,
  type RawSearchParams,
} from "../../../../lib/catalogue";
import { PublicApiError } from "../../../../lib/public-api-client";
import { getStorefrontConfig } from "../../../../lib/storefront-config";

type CollectionPageProps = Readonly<{
  params: Promise<{ slug: string }>;
  searchParams: Promise<RawSearchParams>;
}>;

async function requireCollection(slug: string) {
  try {
    return await getCollection(slug);
  } catch (error: unknown) {
    if (error instanceof PublicApiError && error.statusCode === 404) {
      notFound();
    }

    throw error;
  }
}

export async function generateMetadata({
  params,
}: CollectionPageProps): Promise<Metadata> {
  const { slug } = await params;
  const collection = await requireCollection(slug);

  return {
    description: collection.seo.description ?? collection.description,
    title: collection.seo.title ?? collection.name,
  };
}

export default async function CollectionPage({
  params,
  searchParams,
}: CollectionPageProps) {
  const [{ slug }, rawSearchParams] = await Promise.all([params, searchParams]);
  const query = parseCatalogueQuery(rawSearchParams, { collection: slug });
  const [collection, products, { brand }] = await Promise.all([
    requireCollection(slug),
    getProducts(query),
    getStorefrontConfig(),
  ]);
  const basePath = `/collections/${collection.slug}`;

  return (
    <Section className="catalogue-page">
      <Container>
        <header className="catalogue-page__header catalogue-page__header--collection">
          <Eyebrow>Collection</Eyebrow>
          <Heading as="h1">{collection.name}</Heading>
          <Text>{collection.description}</Text>
          <p className="catalogue-page__count">
            {products.pagination.totalItems} pieces
          </p>
        </header>

        <div className="catalogue-layout">
          <CatalogueControls
            action={basePath}
            facets={products.facets}
            query={query}
          />
          <div className="catalogue-results">
            {products.items.length === 0 ? (
              <CatalogueEmptyState clearHref={basePath} />
            ) : (
              <ProductGrid
                currency={brand.currency}
                locale={brand.locale}
                products={products.items}
              />
            )}
            <CataloguePagination
              basePath={basePath}
              omitCollection
              query={query}
              totalPages={products.pagination.totalPages}
            />
          </div>
        </div>
      </Container>
    </Section>
  );
}
