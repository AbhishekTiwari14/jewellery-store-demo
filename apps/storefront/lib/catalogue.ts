import {
  productListQuerySchema,
  publicCollectionDetailSchema,
  publicCollectionListSchema,
  publicProductDetailSchema,
  publicProductListSchema,
  slugPathParametersSchema,
  type ProductListQuery,
} from "@jewellery/contracts";
import { cache } from "react";

import { fetchPublicApi } from "./public-api-client";

export type RawSearchParams = Readonly<
  Record<string, string | readonly string[] | undefined>
>;

export class CatalogueQueryError extends Error {
  public constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "CatalogueQueryError";
  }
}

export function parseCatalogueQuery(
  searchParams: RawSearchParams,
  overrides: Readonly<{
    collection?: string;
    defaultToRelevance?: boolean;
  }> = {},
): ProductListQuery {
  const input = {
    ...searchParams,
    ...(overrides.collection === undefined
      ? {}
      : { collection: overrides.collection }),
    ...(overrides.defaultToRelevance === true &&
    searchParams.q !== undefined &&
    searchParams.sort === undefined
      ? { sort: "relevance" }
      : {}),
  };
  const result = productListQuerySchema.safeParse(input);

  if (!result.success) {
    throw new CatalogueQueryError("The catalogue URL contains invalid filters.", {
      cause: result.error,
    });
  }

  return result.data;
}

export function catalogueQueryToSearchParams(
  query: ProductListQuery,
): URLSearchParams {
  const params = new URLSearchParams();

  if (query.q !== undefined) params.set("q", query.q);
  if (query.collection !== undefined) params.set("collection", query.collection);
  if (query.category !== undefined) params.set("category", query.category);
  if (query.material !== undefined) params.set("material", query.material);
  if (query.colour !== undefined) params.set("colour", query.colour);
  if (query.minPricePaise !== undefined) {
    params.set("minPricePaise", String(query.minPricePaise));
  }
  if (query.maxPricePaise !== undefined) {
    params.set("maxPricePaise", String(query.maxPricePaise));
  }
  if (query.inStock !== undefined) params.set("inStock", String(query.inStock));
  if (query.featured !== undefined) params.set("featured", String(query.featured));
  if (query.badge !== undefined) params.set("badge", query.badge);
  if (query.page !== 1) params.set("page", String(query.page));
  if (query.pageSize !== 12) params.set("pageSize", String(query.pageSize));
  if (query.sort !== "featured") params.set("sort", query.sort);

  return params;
}

export async function fetchCollections() {
  return fetchPublicApi("/api/v1/collections", publicCollectionListSchema);
}

export async function fetchCollection(slug: string) {
  const params = slugPathParametersSchema.parse({ slug });

  return fetchPublicApi(
    `/api/v1/collections/${encodeURIComponent(params.slug)}`,
    publicCollectionDetailSchema,
  );
}

export async function fetchProducts(query: ProductListQuery) {
  const search = catalogueQueryToSearchParams(query).toString();
  const path = search.length === 0 ? "/api/v1/products" : `/api/v1/products?${search}`;

  return fetchPublicApi(path, publicProductListSchema);
}

export async function fetchProduct(slug: string) {
  const params = slugPathParametersSchema.parse({ slug });

  return fetchPublicApi(
    `/api/v1/products/${encodeURIComponent(params.slug)}`,
    publicProductDetailSchema,
  );
}

export const getCollections = cache(fetchCollections);
export const getCollection = cache(fetchCollection);
export const getProduct = cache(fetchProduct);

const getProductsBySearch = cache(async (search: string) => {
  const response = productListQuerySchema.parse(
    Object.fromEntries(new URLSearchParams(search)),
  );
  return fetchProducts(response);
});

export function getProducts(query: ProductListQuery) {
  return getProductsBySearch(catalogueQueryToSearchParams(query).toString());
}
