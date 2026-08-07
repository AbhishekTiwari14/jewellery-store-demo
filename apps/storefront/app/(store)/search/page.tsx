import type { Metadata } from "next";

import { CatalogueControls } from "../../../components/catalogue/catalogue-controls";
import { CatalogueEmptyState } from "../../../components/catalogue/catalogue-states";
import { CataloguePagination } from "../../../components/catalogue/pagination";
import { ProductGrid } from "../../../components/catalogue/product-grid";
import {
  Container,
  Eyebrow,
  Heading,
  Section,
  Text,
} from "../../../components/ui/primitives";
import {
  getProducts,
  parseCatalogueQuery,
  type RawSearchParams,
} from "../../../lib/catalogue";
import { getStorefrontConfig } from "../../../lib/storefront-config";

export const metadata: Metadata = {
  description: "Search and filter the complete jewellery catalogue.",
  title: "Search",
};

type SearchPageProps = Readonly<{
  searchParams: Promise<RawSearchParams>;
}>;

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const rawSearchParams = await searchParams;
  const query = parseCatalogueQuery(rawSearchParams, {
    defaultToRelevance: true,
  });
  const [products, { brand }] = await Promise.all([
    getProducts(query),
    getStorefrontConfig(),
  ]);
  const resultDescription =
    query.q === undefined
      ? `${products.pagination.totalItems} pieces in the complete catalogue.`
      : `${products.pagination.totalItems} results for “${query.q}”.`;

  return (
    <Section className="catalogue-page">
      <Container>
        <header className="catalogue-page__header">
          <Eyebrow>Discover</Eyebrow>
          <Heading as="h1">
            {query.q === undefined ? "Find your piece." : "Search results."}
          </Heading>
          <Text>{resultDescription}</Text>
        </header>

        <div className="catalogue-layout">
          <CatalogueControls
            action="/search"
            facets={products.facets}
            query={query}
            showSearch
          />
          <div className="catalogue-results">
            {products.items.length === 0 ? (
              <CatalogueEmptyState clearHref="/search" />
            ) : (
              <ProductGrid
                currency={brand.currency}
                locale={brand.locale}
                products={products.items}
              />
            )}
            <CataloguePagination
              basePath="/search"
              query={query}
              totalPages={products.pagination.totalPages}
            />
          </div>
        </div>
      </Container>
    </Section>
  );
}
