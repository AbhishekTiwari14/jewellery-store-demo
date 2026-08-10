import {
  ERROR_CODES,
  adminCollectionListSchema,
  adminCollectionOptionsSchema,
  adminCollectionViewSchema,
  adminProductListSchema,
  adminProductInputSchema,
  adminProductViewSchema,
  type AdminCatalogueListQuery,
  type AdminCollectionInput,
  type AdminCollectionList,
  type AdminCollectionOptions,
  type AdminCollectionView,
  type AdminProductInput,
  type AdminProductList,
  type AdminProductView,
  type ProductStatus,
} from "@jewellery/contracts";

import { AppError } from "../errors/app-error.js";
import {
  AdminCatalogueRepository,
  type AdminCatalogueActor,
  type AdminCatalogueRepositoryPort,
  type AdminCollectionRecord,
  type AdminProductRecord,
} from "../repositories/admin-catalogue-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";

export interface AdminCatalogueServicePort {
  createCollection(principal: AdminAuthenticatedPrincipal, input: AdminCollectionInput): Promise<AdminCollectionView>;
  createProduct(principal: AdminAuthenticatedPrincipal, input: AdminProductInput): Promise<AdminProductView>;
  duplicateProduct(principal: AdminAuthenticatedPrincipal, entityId: string): Promise<AdminProductView>;
  getCollection(principal: AdminAuthenticatedPrincipal, entityId: string): Promise<AdminCollectionView>;
  getCollectionOptions(principal: AdminAuthenticatedPrincipal): Promise<AdminCollectionOptions>;
  getProduct(principal: AdminAuthenticatedPrincipal, entityId: string): Promise<AdminProductView>;
  listCollections(principal: AdminAuthenticatedPrincipal, query: AdminCatalogueListQuery): Promise<AdminCollectionList>;
  listProducts(principal: AdminAuthenticatedPrincipal, query: AdminCatalogueListQuery): Promise<AdminProductList>;
  transitionCollection(principal: AdminAuthenticatedPrincipal, entityId: string, targetStatus: ProductStatus): Promise<AdminCollectionView>;
  transitionProduct(principal: AdminAuthenticatedPrincipal, entityId: string, targetStatus: ProductStatus): Promise<AdminProductView>;
  updateCollection(principal: AdminAuthenticatedPrincipal, entityId: string, input: AdminCollectionInput): Promise<AdminCollectionView>;
  updateProduct(principal: AdminAuthenticatedPrincipal, entityId: string, input: AdminProductInput): Promise<AdminProductView>;
}

type Dependencies = Readonly<{
  now?: () => Date;
  repository?: AdminCatalogueRepositoryPort;
}>;

const transitions: Readonly<Record<ProductStatus, readonly ProductStatus[]>> = {
  archived: ["draft"],
  draft: ["archived", "published"],
  published: ["archived", "draft"],
};

function actor(principal: AdminAuthenticatedPrincipal): AdminCatalogueActor {
  return {
    adminUserId: principal.user.id,
    brandId: principal.brandId,
    name: principal.user.name,
  };
}

function collectionStatus(record: AdminCollectionRecord): ProductStatus {
  if (record.deletedAt !== null && record.deletedAt !== undefined) return "archived";
  if (record.publishedAt !== null && record.publishedAt !== undefined) return "published";
  return "draft";
}

function optionalSeo(seo: AdminProductRecord["seo"] | AdminCollectionRecord["seo"]) {
  return {
    ...(seo.description === null || seo.description === undefined
      ? {}
      : { description: seo.description }),
    ...(seo.title === null || seo.title === undefined ? {} : { title: seo.title }),
  };
}

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11_000
  );
}

export class AdminCatalogueService implements AdminCatalogueServicePort {
  private readonly now: () => Date;
  private readonly repository: AdminCatalogueRepositoryPort;

  public constructor(dependencies: Dependencies = {}) {
    this.now = dependencies.now ?? (() => new Date());
    this.repository = dependencies.repository ?? new AdminCatalogueRepository();
  }

  public async listProducts(
    principal: AdminAuthenticatedPrincipal,
    query: AdminCatalogueListQuery,
  ): Promise<AdminProductList> {
    const result = await this.repository.listProducts(principal.brandId, query);
    return adminProductListSchema.parse({
      items: result.items.map((product) => ({
        category: product.category,
        name: product.name,
        productId: product._id.toString(),
        slug: product.slug,
        status: product.status,
        updatedAt: product.updatedAt.toISOString(),
        variantCount: product.variants.length,
        ...(product.media[0] === undefined
          ? {}
          : { mediaUrl: product.media[0].url }),
      })),
      pagination: this.pagination(query, result.totalItems),
    });
  }

  public async listCollections(
    principal: AdminAuthenticatedPrincipal,
    query: AdminCatalogueListQuery,
  ): Promise<AdminCollectionList> {
    const result = await this.repository.listCollections(principal.brandId, query);
    return adminCollectionListSchema.parse({
      items: result.items.map((collection) => ({
        collectionId: collection._id.toString(),
        isFeatured: collection.isFeatured,
        name: collection.name,
        productCount: collection.productCount ?? 0,
        slug: collection.slug,
        sortOrder: collection.sortOrder,
        status: collectionStatus(collection),
        updatedAt: collection.updatedAt.toISOString(),
      })),
      pagination: this.pagination(query, result.totalItems),
    });
  }

  public async getCollectionOptions(
    principal: AdminAuthenticatedPrincipal,
  ): Promise<AdminCollectionOptions> {
    const collections = await this.repository.listCollectionOptions(
      principal.brandId,
    );
    return adminCollectionOptionsSchema.parse(
      collections.map((collection) => ({
        collectionId: collection._id.toString(),
        name: collection.name,
        status: collectionStatus(collection),
      })),
    );
  }

  public async getProduct(principal: AdminAuthenticatedPrincipal, entityId: string) {
    const product = await this.requireProduct(principal.brandId, entityId);
    return this.toProductView(principal.brandId, product);
  }

  public async getCollection(principal: AdminAuthenticatedPrincipal, entityId: string) {
    const collection = await this.requireCollection(principal.brandId, entityId);
    return this.toCollectionView(principal.brandId, collection);
  }

  public async createProduct(
    principal: AdminAuthenticatedPrincipal,
    input: AdminProductInput,
  ) {
    if (input.variants.some((variant) => variant.variantId !== undefined)) {
      throw this.badRequest("New products cannot reference existing variant IDs.");
    }
    await this.validateProductReferences(principal.brandId, input);
    await this.ensureProductUnique(principal.brandId, input);
    try {
      const product = await this.repository.createProduct(input, actor(principal));
      return this.toProductView(principal.brandId, product);
    } catch (error: unknown) {
      if (isDuplicateKey(error)) throw this.conflict("Product slug or SKU is already in use.");
      throw error;
    }
  }

  public async updateProduct(
    principal: AdminAuthenticatedPrincipal,
    entityId: string,
    input: AdminProductInput,
  ) {
    const current = await this.requireProduct(principal.brandId, entityId);
    if (current.status === "archived") {
      throw this.conflict("Restore an archived product to draft before editing it.");
    }
    await this.validateProductReferences(principal.brandId, input);
    await this.ensureProductUnique(principal.brandId, input, entityId);
    const currentVariantIds = new Set(
      current.variants.map((variant) => variant._id.toString()),
    );
    const submittedVariantIds = new Set(
      input.variants.flatMap((variant) =>
        variant.variantId === undefined ? [] : [variant.variantId],
      ),
    );
    if ([...currentVariantIds].some((variantId) => !submittedVariantIds.has(variantId))) {
      throw this.badRequest(
        "Existing variants cannot be removed; mark them inactive to preserve inventory history.",
      );
    }
    for (const variant of input.variants) {
      if (
        variant.variantId !== undefined &&
        !currentVariantIds.has(variant.variantId)
      ) {
        throw this.badRequest("A variant ID does not belong to this product.");
      }
    }
    try {
      const product = await this.repository.updateProduct(
        entityId,
        input,
        actor(principal),
        this.productChanges(current, input),
      );
      if (product === null) throw this.notFound("Product");
      return this.toProductView(principal.brandId, product);
    } catch (error: unknown) {
      if (isDuplicateKey(error)) throw this.conflict("Product slug or SKU is already in use.");
      throw error;
    }
  }

  public async createCollection(
    principal: AdminAuthenticatedPrincipal,
    input: AdminCollectionInput,
  ) {
    await this.ensureCollectionUnique(principal.brandId, input.slug);
    try {
      const collection = await this.repository.createCollection(
        input,
        actor(principal),
      );
      return this.toCollectionView(principal.brandId, collection);
    } catch (error: unknown) {
      if (isDuplicateKey(error)) throw this.conflict("Collection slug is already in use.");
      throw error;
    }
  }

  public async updateCollection(
    principal: AdminAuthenticatedPrincipal,
    entityId: string,
    input: AdminCollectionInput,
  ) {
    const current = await this.requireCollection(principal.brandId, entityId);
    if (collectionStatus(current) === "archived") {
      throw this.conflict("Restore an archived collection to draft before editing it.");
    }
    await this.ensureCollectionUnique(principal.brandId, input.slug, entityId);
    try {
      const collection = await this.repository.updateCollection(
        entityId,
        input,
        actor(principal),
        this.collectionChanges(current, input),
      );
      if (collection === null) throw this.notFound("Collection");
      return this.toCollectionView(principal.brandId, collection);
    } catch (error: unknown) {
      if (isDuplicateKey(error)) throw this.conflict("Collection slug is already in use.");
      throw error;
    }
  }

  public async transitionProduct(
    principal: AdminAuthenticatedPrincipal,
    entityId: string,
    targetStatus: ProductStatus,
  ) {
    const current = await this.requireProduct(principal.brandId, entityId);
    if (current.status === targetStatus) return this.toProductView(principal.brandId, current);
    this.validateTransition(current.status, targetStatus);
    if (
      targetStatus === "published" &&
      (current.media.length === 0 ||
        !current.variants.some((variant) => variant.isActive))
    ) {
      throw this.conflict(
        "A product needs media and at least one active variant before publishing.",
      );
    }
    const product = await this.repository.updateProductLifecycle(
      entityId,
      targetStatus,
      actor(principal),
      current.status,
      this.now(),
    );
    if (product === null) throw this.notFound("Product");
    return this.toProductView(principal.brandId, product);
  }

  public async transitionCollection(
    principal: AdminAuthenticatedPrincipal,
    entityId: string,
    targetStatus: ProductStatus,
  ) {
    const current = await this.requireCollection(principal.brandId, entityId);
    const status = collectionStatus(current);
    if (status === targetStatus) return this.toCollectionView(principal.brandId, current);
    this.validateTransition(status, targetStatus);
    const collection = await this.repository.updateCollectionLifecycle(
      entityId,
      targetStatus,
      actor(principal),
      status,
      this.now(),
    );
    if (collection === null) throw this.notFound("Collection");
    return this.toCollectionView(principal.brandId, collection);
  }

  public async duplicateProduct(
    principal: AdminAuthenticatedPrincipal,
    entityId: string,
  ) {
    const source = await this.requireProduct(principal.brandId, entityId);
    const slug = await this.uniqueDuplicateSlug(principal.brandId, source.slug);
    const skus: string[] = [];
    for (const variant of source.variants) {
      skus.push(await this.uniqueDuplicateSku(principal.brandId, variant.sku));
    }
    const duplicate = adminProductInputSchema.parse({
      badges: source.badges,
      category: source.category,
      collectionIds: source.collectionIds.map((id) => id.toString()),
      description: source.description,
      isFeatured: false,
      media: [...source.media]
        .sort((left, right) => left.sortOrder - right.sortOrder)
        .map(({ alt, url }) => ({ alt, url })),
      name: `${source.name} Copy`,
      seo: optionalSeo(source.seo),
      shortDescription: source.shortDescription,
      slug,
      tags: source.tags,
      variants: source.variants.map((variant, index) => ({
        colour: variant.colour,
        finish: variant.finish,
        isActive: variant.isActive,
        material: variant.material,
        pricePaise: variant.pricePaise,
        sku: skus[index] as string,
        title: variant.title,
        weightGrams: variant.weightGrams,
        ...(variant.compareAtPricePaise === null ||
        variant.compareAtPricePaise === undefined
          ? {}
          : { compareAtPricePaise: variant.compareAtPricePaise }),
        ...(variant.size === null || variant.size === undefined
          ? {}
          : { size: variant.size }),
      })),
    });
    const created = await this.repository.createProduct(duplicate, actor(principal));
    await this.repository.appendAudit({
      action: "duplicated",
      actor: actor(principal),
      changeSummary: [`Duplicated from ${source.name}.`],
      entityId: created._id,
      entityType: "product",
      sourceEntityId: source._id,
      toStatus: "draft",
    });
    return this.toProductView(principal.brandId, created);
  }

  private async toProductView(brandId: string, product: AdminProductRecord) {
    const auditTrail = await this.repository.listAudit(
      brandId,
      "product",
      product._id.toString(),
    );
    return adminProductViewSchema.parse({
      auditTrail,
      badges: product.badges,
      category: product.category,
      collectionIds: product.collectionIds.map((id) => id.toString()),
      description: product.description,
      isFeatured: product.isFeatured,
      media: [...product.media]
        .sort((left, right) => left.sortOrder - right.sortOrder)
        .map(({ alt, url }) => ({ alt, url })),
      name: product.name,
      productId: product._id.toString(),
      seo: optionalSeo(product.seo),
      shortDescription: product.shortDescription,
      slug: product.slug,
      status: product.status,
      tags: product.tags,
      updatedAt: product.updatedAt.toISOString(),
      variants: product.variants.map((variant) => ({
        colour: variant.colour,
        finish: variant.finish,
        isActive: variant.isActive,
        material: variant.material,
        pricePaise: variant.pricePaise,
        sku: variant.sku,
        title: variant.title,
        variantId: variant._id.toString(),
        weightGrams: variant.weightGrams,
        ...(variant.compareAtPricePaise === null ||
        variant.compareAtPricePaise === undefined
          ? {}
          : { compareAtPricePaise: variant.compareAtPricePaise }),
        ...(variant.size === null || variant.size === undefined
          ? {}
          : { size: variant.size }),
      })),
      ...(product.publishedAt === null || product.publishedAt === undefined
        ? {}
        : { publishedAt: product.publishedAt.toISOString() }),
    });
  }

  private async toCollectionView(
    brandId: string,
    collection: AdminCollectionRecord,
  ) {
    return adminCollectionViewSchema.parse({
      auditTrail: await this.repository.listAudit(
        brandId,
        "collection",
        collection._id.toString(),
      ),
      collectionId: collection._id.toString(),
      description: collection.description,
      isFeatured: collection.isFeatured,
      name: collection.name,
      seo: optionalSeo(collection.seo),
      slug: collection.slug,
      sortOrder: collection.sortOrder,
      status: collectionStatus(collection),
      updatedAt: collection.updatedAt.toISOString(),
      ...(collection.heroImageUrl === null || collection.heroImageUrl === undefined
        ? {}
        : { heroImageUrl: collection.heroImageUrl }),
    });
  }

  private pagination(query: AdminCatalogueListQuery, totalItems: number) {
    return {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / query.pageSize),
    };
  }

  private async requireProduct(brandId: string, entityId: string) {
    const product = await this.repository.findProduct(brandId, entityId);
    if (product === null) throw this.notFound("Product");
    return product;
  }

  private async requireCollection(brandId: string, entityId: string) {
    const collection = await this.repository.findCollection(brandId, entityId);
    if (collection === null) throw this.notFound("Collection");
    return collection;
  }

  private async ensureProductUnique(
    brandId: string,
    input: AdminProductInput,
    excludeId?: string,
  ) {
    if (await this.repository.productSlugExists(brandId, input.slug, excludeId)) {
      throw this.conflict("Product slug is already in use.", { field: "slug" });
    }
    for (const variant of input.variants) {
      if (await this.repository.skuExists(brandId, variant.sku, excludeId)) {
        throw this.conflict(`SKU ${variant.sku} is already in use.`, {
          field: "variants.sku",
          sku: variant.sku,
        });
      }
    }
  }

  private async ensureCollectionUnique(
    brandId: string,
    slug: string,
    excludeId?: string,
  ) {
    if (await this.repository.collectionSlugExists(brandId, slug, excludeId)) {
      throw this.conflict("Collection slug is already in use.", { field: "slug" });
    }
  }

  private async validateProductReferences(brandId: string, input: AdminProductInput) {
    const valid = new Set(
      (await this.repository.listCollectionOptions(brandId)).map((collection) =>
        collection._id.toString(),
      ),
    );
    if (input.collectionIds.some((id) => !valid.has(id))) {
      throw this.badRequest("A selected collection does not belong to this brand.");
    }
  }

  private validateTransition(from: ProductStatus, to: ProductStatus) {
    if (!transitions[from].includes(to)) {
      throw this.conflict(`Cannot move directly from ${from} to ${to}.`);
    }
  }

  private productChanges(current: AdminProductRecord, input: AdminProductInput) {
    const changes: string[] = [];
    if (current.name !== input.name) changes.push("Name changed.");
    if (current.slug !== input.slug) changes.push("Slug changed.");
    if (current.description !== input.description) changes.push("Description changed.");
    if (current.variants.length !== input.variants.length) changes.push("Variant set changed.");
    if (JSON.stringify(current.media.map(({ alt, url }) => ({ alt, url }))) !== JSON.stringify(input.media)) {
      changes.push("Media order or content changed.");
    }
    return changes.length === 0 ? ["Product details saved."] : changes;
  }

  private collectionChanges(current: AdminCollectionRecord, input: AdminCollectionInput) {
    const changes: string[] = [];
    if (current.name !== input.name) changes.push("Name changed.");
    if (current.slug !== input.slug) changes.push("Slug changed.");
    if (current.description !== input.description) changes.push("Description changed.");
    return changes.length === 0 ? ["Collection details saved."] : changes;
  }

  private async uniqueDuplicateSlug(brandId: string, source: string) {
    for (let suffix = 1; suffix <= 100; suffix += 1) {
      const ending = `-copy${suffix === 1 ? "" : `-${suffix}`}`;
      const candidate = `${source.slice(0, 120 - ending.length)}${ending}`;
      if (!(await this.repository.productSlugExists(brandId, candidate))) return candidate;
    }
    throw this.conflict("A unique duplicate slug could not be generated.");
  }

  private async uniqueDuplicateSku(brandId: string, source: string) {
    for (let suffix = 1; suffix <= 100; suffix += 1) {
      const ending = `-COPY${suffix === 1 ? "" : suffix}`;
      const candidate = `${source.slice(0, 64 - ending.length)}${ending}`;
      if (!(await this.repository.skuExists(brandId, candidate))) return candidate;
    }
    throw this.conflict("A unique duplicate SKU could not be generated.");
  }

  private notFound(entity: "Collection" | "Product") {
    return new AppError({
      code: ERROR_CODES.NOT_FOUND,
      message: `${entity} was not found.`,
      statusCode: 404,
    });
  }

  private conflict(message: string, details?: unknown) {
    return new AppError({
      code: ERROR_CODES.CONFLICT,
      message,
      statusCode: 409,
      ...(details === undefined ? {} : { details }),
    });
  }

  private badRequest(message: string) {
    return new AppError({
      code: ERROR_CODES.BAD_REQUEST,
      message,
      statusCode: 400,
    });
  }
}
