export type ProductSearchInput = Readonly<{
  brandId: string;
  query: string;
}>;

export interface SearchProvider {
  searchProductIds(input: ProductSearchInput): Promise<readonly string[]>;
}
