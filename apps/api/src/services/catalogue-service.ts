import {
  catalogueFacetsSchema,
  ERROR_CODES,
  paginationSchema,
  publicCollectionDetailSchema,
  publicCollectionListSchema,
  publicCollectionSummarySchema,
  publicProductCardSchema,
  publicProductDetailSchema,
  publicProductListSchema,
  publicProductVariantSchema,
  type ProductListQuery,
  type PublicCollectionDetail,
  type PublicCollectionList,
  type PublicCollectionSummary,
  type PublicProductCard,
  type PublicProductDetail,
  type PublicProductList,
} from "@jewellery/contracts";

import { AppError } from "../errors/app-error.js";
import {
  BrandConfigRepository,
  type BrandConfigRepositoryPort,
} from "../repositories/brand-config-repository.js";
import {
  PublicCatalogueRepository,
  type PublicCatalogueRepositoryPort,
  type PublicCollectionRecord,
  type PublicProductRecord,
} from "../repositories/public-catalogue-repository.js";
import { MongoTextSearchProvider } from "../search/mongo-text-search-provider.js";
import type { SearchProvider } from "../search/search-provider.js";

export interface PublicCatalogueServicePort {
  getCollection(slug: string): Promise<PublicCollectionDetail>;
  getProduct(slug: string): Promise<PublicProductDetail>;
  listCollections(): Promise<PublicCollectionList>;
  listProducts(
    query: ProductListQuery,
    options?: Readonly<{ allowDisabledSearch?: boolean }>,
  ): Promise<PublicProductList>;
}

export class CatalogueService implements PublicCatalogueServicePort {
  private readonly brandRepository: BrandConfigRepositoryPort;
  private readonly catalogueRepository: PublicCatalogueRepositoryPort;
  private readonly searchProvider: SearchProvider;

  public constructor(
    catalogueRepository: PublicCatalogueRepositoryPort =
      new PublicCatalogueRepository(),
    brandRepository: BrandConfigRepositoryPort = new BrandConfigRepository(),
    searchProvider: SearchProvider = new MongoTextSearchProvider(),
  ) {
    this.catalogueRepository = catalogueRepository;
    this.brandRepository = brandRepository;
    this.searchProvider = searchProvider;
  }

  public async listCollections(): Promise<PublicCollectionList> {
    const brand = await this.requireActiveBrand();
    const collections = await this.catalogueRepository.listCollections(
      brand.brandId,
    );

    return publicCollectionListSchema.parse({
      items: collections.map((collection) =>
        this.toCollectionSummary(collection),
      ),
    });
  }

  public async getCollection(slug: string): Promise<PublicCollectionDetail> {
    const brand = await this.requireActiveBrand();
    const collection = await this.catalogueRepository.findCollectionBySlug(
      brand.brandId,
      slug,
    );

    if (collection === null) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        message: "Collection was not found.",
        statusCode: 404,
      });
    }

    return publicCollectionDetailSchema.parse({
      ...this.toCollectionSummary(collection),
      seo: collection.seo,
    });
  }

  public async listProducts(
    query: ProductListQuery,
    options: Readonly<{ allowDisabledSearch?: boolean }> = {},
  ): Promise<PublicProductList> {
    const brand = await this.requireActiveBrand();
    let collectionId: string | undefined;

    if (query.collection !== undefined) {
      const collection = await this.catalogueRepository.findCollectionBySlug(
        brand.brandId,
        query.collection,
      );

      if (collection === null) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          message: "Collection was not found.",
          statusCode: 404,
        });
      }

      collectionId = collection.collectionId;
    }

    if (query.q !== undefined && !brand.searchEnabled && options.allowDisabledSearch !== true) {
      throw new AppError({
        code: ERROR_CODES.BAD_REQUEST,
        message: "Search is not enabled for this store.",
        statusCode: 400,
      });
    }

    const searchProductIds =
      query.q === undefined
        ? undefined
        : await this.searchProvider.searchProductIds({
            brandId: brand.brandId,
            query: query.q,
          });
    const result = await this.catalogueRepository.listProducts({
      brandId: brand.brandId,
      query,
      ...(collectionId === undefined ? {} : { collectionId }),
      ...(searchProductIds === undefined ? {} : { searchProductIds }),
    });
    const totalPages =
      result.totalItems === 0
        ? 0
        : Math.ceil(result.totalItems / query.pageSize);

    return publicProductListSchema.parse({
      facets: catalogueFacetsSchema.parse(result.facets),
      items: result.items.map((product) => this.toProductCard(product)),
      pagination: paginationSchema.parse({
        page: query.page,
        pageSize: query.pageSize,
        totalItems: result.totalItems,
        totalPages,
      }),
    });
  }

  public async getProduct(slug: string): Promise<PublicProductDetail> {
    const brand = await this.requireActiveBrand();
    const product = await this.catalogueRepository.findProductBySlug(
      brand.brandId,
      slug,
    );

    if (product === null) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        message: "Product was not found.",
        statusCode: 404,
      });
    }

    const collections = await this.catalogueRepository.findCollectionsByIds(
      brand.brandId,
      product.collectionIds,
    );

    return publicProductDetailSchema.parse({
      ...this.toProductCard(product),
      collections: collections.map((collection) => ({
        collectionId: collection.collectionId,
        name: collection.name,
        slug: collection.slug,
      })),
      description: product.description,
      media: product.media.map((media) => ({
        alt: media.alt,
        url: media.url,
      })),
      seo: product.seo,
      tags: product.tags,
      variants: product.variants.map((variant) =>
        publicProductVariantSchema.parse({
          availability: variant.inStock ? "in_stock" : "out_of_stock",
          colour: variant.colour,
          finish: variant.finish,
          material: variant.material,
          pricePaise: variant.pricePaise,
          title: variant.title,
          variantId: variant.variantId,
          ...(variant.compareAtPricePaise === undefined
            ? {}
            : { compareAtPricePaise: variant.compareAtPricePaise }),
          ...(variant.size === undefined ? {} : { size: variant.size }),
        }),
      ),
    });
  }

  private async requireActiveBrand(): Promise<{
    brandId: string;
    searchEnabled: boolean;
  }> {
    const brand = await this.brandRepository.findActiveBrand();

    if (brand === null) {
      throw new AppError({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: "Storefront configuration is not available.",
        statusCode: 503,
      });
    }

    return {
      brandId: brand._id.toString(),
      searchEnabled: brand.features.searchEnabled,
    };
  }

  private toCollectionSummary(
    collection: PublicCollectionRecord,
  ): PublicCollectionSummary {
    return publicCollectionSummarySchema.parse({
      collectionId: collection.collectionId,
      description: collection.description,
      isFeatured: collection.isFeatured,
      name: collection.name,
      productCount: collection.productCount,
      slug: collection.slug,
      ...(collection.heroImageUrl === undefined
        ? {}
        : { heroImageUrl: collection.heroImageUrl }),
    });
  }

  private toProductCard(product: PublicProductRecord): PublicProductCard {
    const primaryMedia = product.media[0];
    const prices = product.variants.map((variant) => variant.pricePaise);

    if (primaryMedia === undefined || prices.length === 0) {
      throw new Error(
        `Published product ${product.productId} has no public media or active variants.`,
      );
    }

    const compareAtPrices = product.variants.flatMap((variant) =>
      variant.compareAtPricePaise === undefined
        ? []
        : [variant.compareAtPricePaise],
    );

    return publicProductCardSchema.parse({
      availability: product.variants.some((variant) => variant.inStock)
        ? "in_stock"
        : "out_of_stock",
      badges: product.badges,
      category: product.category,
      media: {
        alt: primaryMedia.alt,
        url: primaryMedia.url,
      },
      name: product.name,
      price: {
        maxPricePaise: Math.max(...prices),
        minPricePaise: Math.min(...prices),
        ...(compareAtPrices.length === 0
          ? {}
          : { minCompareAtPricePaise: Math.min(...compareAtPrices) }),
      },
      productId: product.productId,
      publishedAt: product.publishedAt.toISOString(),
      shortDescription: product.shortDescription,
      slug: product.slug,
    });
  }
}
