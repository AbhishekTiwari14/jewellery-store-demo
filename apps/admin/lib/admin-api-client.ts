import {
  adminLogoutResultSchema,
  adminCollectionListSchema,
  adminCollectionOptionsSchema,
  adminCollectionViewSchema,
  adminOverviewSchema,
  adminAnalyticsDashboardSchema,
  adminAnalyticsBackfillResultSchema,
  adminAutomationStatusSchema,
  adminInsightGenerateResultSchema,
  adminInsightListSchema,
  adminInsightSchema,
  adminReportListSchema,
  adminReportSchema,
  reportDeliveryListSchema,
  reportDeliveryResultSchema,
  adminOrderDetailSchema,
  adminOrderListSchema,
  adminOrderMutationResultSchema,
  adminInventoryItemSchema,
  adminInventoryListSchema,
  adminInventoryMovementListSchema,
  adminInventoryMutationResultSchema,
  adminProductListSchema,
  adminProductViewSchema,
  adminRevokeOtherSessionsResultSchema,
  adminSessionViewSchema,
  apiSuccessUnknownSchema,
  type AdminLoginBody,
  type AdminCatalogueListQuery,
  type AdminCollectionInput,
  type AdminCollectionList,
  type AdminCollectionOptions,
  type AdminCollectionView,
  type AdminLogoutResult,
  type AdminOverview,
  type AdminAnalyticsBackfillBody,
  type AdminAnalyticsBackfillResult,
  type AdminAnalyticsDashboard,
  type AdminAutomationStatus,
  type AdminAnalyticsQuery,
  type AdminInsight,
  type AdminInsightGenerateBody,
  type AdminInsightGenerateResult,
  type AdminInsightList,
  type AdminInsightListQuery,
  type InsightStatus,
  type AdminReport,
  type AdminReportGenerateBody,
  type AdminReportList,
  type AdminReportListQuery,
  type ReportDeliveryList,
  type ReportDeliveryResult,
  type AdminOrderDemoActionBody,
  type AdminOrderDetail,
  type AdminOrderExportQuery,
  type AdminOrderFulfilmentBody,
  type AdminOrderList,
  type AdminOrderListQuery,
  type AdminOrderMutationResult,
  type AdminOrderNoteBody,
  type AdminOrderStatusBody,
  type AdminInventoryAdjustmentBody,
  type AdminInventoryExportQuery,
  type AdminInventoryItem,
  type AdminInventoryList,
  type AdminInventoryListQuery,
  type AdminInventoryMovementList,
  type AdminInventoryMovementListQuery,
  type AdminInventoryMutationResult,
  type AdminInventoryThresholdBody,
  type AdminProductInput,
  type AdminProductList,
  type AdminProductView,
  type AdminRevokeOtherSessionsResult,
  type AdminSessionView,
  adminDiscountDeleteResultSchema,
  adminDiscountListSchema,
  adminDiscountViewSchema,
  type AdminDiscountDeleteResult,
  type AdminDiscountInput,
  type AdminDiscountList,
  type AdminDiscountListQuery,
  type AdminDiscountView,
  demoControlStatusSchema,
  demoResetResultSchema,
  demoSimulationResultSchema,
  type DemoControlStatus,
  type DemoResetBody,
  type DemoResetResult,
  type DemoSimulationBody,
  type DemoSimulationResult,
  mediaAssetSchema,
  mediaDeleteResultSchema,
  publicCollectionListSchema,
  publicProductListSchema,
  productCsvDryRunResultSchema,
  productCsvImportResultSchema,
  type MediaAsset,
  type MediaDeleteResult,
  type MediaUploadQuery,
  type ProductCsvDryRunResult,
  type ProductCsvImportResult,
  type PublicCollectionSummary,
  type PublicProductCard,
} from "@jewellery/contracts";
import {
  adminStorefrontConfigSchema,
  brandConfigurationDocumentSchema,
  createDefaultHomepageHeroSlides,
  privateBrandSettingsSchema,
  publicStorefrontConfigSchema,
  storefrontContentSchema,
  type AdminStorefrontConfig,
  type BrandConfigurationDocument,
  type HeroSlideConfiguration,
  type PrivateBrandSettings,
  type PrivateBrandSettingsInput,
  type StorefrontContent,
  type StorefrontMerchandising,
} from "@jewellery/config";

const localApiUrl = "http://localhost:4000";

export class AdminApiError extends Error {
  public readonly statusCode?: number;

  public constructor(
    message: string,
    options: Readonly<{ cause?: unknown; statusCode?: number }> = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "AdminApiError";
    if (options.statusCode !== undefined) this.statusCode = options.statusCode;
  }
}

type RuntimeSchema<TOutput> = Readonly<{
  parse: (input: unknown) => TOutput;
}>;

function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;

  if (configured === undefined && process.env.NODE_ENV === "production") {
    throw new AdminApiError(
      "NEXT_PUBLIC_API_URL must be configured for the production admin app.",
    );
  }

  try {
    const url = new URL(configured ?? localApiUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error();
    return url.origin;
  } catch (error: unknown) {
    throw new AdminApiError("NEXT_PUBLIC_API_URL must be a valid HTTP URL.", {
      cause: error,
    });
  }
}

async function requestAdminApi<TOutput>(
  path: string,
  schema: RuntimeSchema<TOutput>,
  init: RequestInit = {},
  timeoutMs = 20_000,
): Promise<TOutput> {
  let response: Response;

  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...init.headers,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error: unknown) {
    throw new AdminApiError("The admin app could not reach its API.", {
      cause: error,
    });
  }

  if (!response.ok) {
    throw new AdminApiError(
      response.status === 401
        ? "Your admin session is not active."
        : `The admin API returned HTTP ${response.status}.`,
      { statusCode: response.status },
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error: unknown) {
    throw new AdminApiError("The admin API response was not valid JSON.", {
      cause: error,
    });
  }

  const envelope = apiSuccessUnknownSchema.safeParse(payload);
  if (!envelope.success) {
    throw new AdminApiError("The admin API returned an invalid response.", {
      cause: envelope.error,
    });
  }

  try {
    return schema.parse(envelope.data.data);
  } catch (error: unknown) {
    throw new AdminApiError("The admin API returned an invalid response.", {
      cause: error,
    });
  }
}

export function loginAdmin(input: AdminLoginBody): Promise<AdminSessionView> {
  return requestAdminApi("/api/v1/admin/auth/login", adminSessionViewSchema, {
    body: JSON.stringify(input),
    method: "POST",
  });
}

export function getAdminSession(): Promise<AdminSessionView> {
  return requestAdminApi("/api/v1/admin/auth/session", adminSessionViewSchema);
}

export function getAdminOverview(): Promise<AdminOverview> {
  return requestAdminApi("/api/v1/admin/overview", adminOverviewSchema);
}

export function getAdminAnalytics(query: AdminAnalyticsQuery): Promise<AdminAnalyticsDashboard> {
  const parameters = new URLSearchParams(query);
  return requestAdminApi(`/api/v1/admin/analytics?${parameters.toString()}`, adminAnalyticsDashboardSchema);
}

export function backfillAdminAnalytics(input: AdminAnalyticsBackfillBody): Promise<AdminAnalyticsBackfillResult> {
  return requestAdminApi("/api/v1/admin/analytics/backfill", adminAnalyticsBackfillResultSchema, { body: JSON.stringify(input), method: "POST" });
}

export function listAdminInsights(query: AdminInsightListQuery): Promise<AdminInsightList> {
  const parameters = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize), status: query.status });
  return requestAdminApi(`/api/v1/admin/insights?${parameters.toString()}`, adminInsightListSchema);
}

export function generateAdminInsights(input: AdminInsightGenerateBody): Promise<AdminInsightGenerateResult> {
  return requestAdminApi("/api/v1/admin/insights/generate", adminInsightGenerateResultSchema, { body: JSON.stringify(input), method: "POST" });
}

export function setAdminInsightStatus(insightId: string, status: InsightStatus): Promise<AdminInsight> {
  return requestAdminApi(`/api/v1/admin/insights/${encodeURIComponent(insightId)}/status`, adminInsightSchema, { body: JSON.stringify({ status }), method: "PATCH" });
}

export function listAdminDiscounts(query: AdminDiscountListQuery): Promise<AdminDiscountList> {
  const parameters = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize), ...(query.q === undefined ? {} : { q: query.q }), ...(query.active === undefined ? {} : { active: String(query.active) }) });
  return requestAdminApi(`/api/v1/admin/discounts?${parameters.toString()}`, adminDiscountListSchema);
}
export function getAdminDiscount(id: string): Promise<AdminDiscountView> { return requestAdminApi(`/api/v1/admin/discounts/${encodeURIComponent(id)}`, adminDiscountViewSchema); }
export function saveAdminDiscount(input: AdminDiscountInput, id?: string): Promise<AdminDiscountView> { return requestAdminApi(id === undefined ? "/api/v1/admin/discounts" : `/api/v1/admin/discounts/${encodeURIComponent(id)}`, adminDiscountViewSchema, { body: JSON.stringify(input), method: id === undefined ? "POST" : "PUT" }); }
export function archiveAdminDiscount(id: string): Promise<AdminDiscountDeleteResult> { return requestAdminApi(`/api/v1/admin/discounts/${encodeURIComponent(id)}`, adminDiscountDeleteResultSchema, { method: "DELETE" }); }
export function getAdminContent(): Promise<StorefrontContent> { return requestAdminApi("/api/v1/admin/content", storefrontContentSchema); }
export function saveAdminContent(input: StorefrontContent): Promise<StorefrontContent> { return requestAdminApi("/api/v1/admin/content", storefrontContentSchema, { body: JSON.stringify(input), method: "PUT" }); }
export function getAdminStorefrontConfig(): Promise<AdminStorefrontConfig> { return requestAdminApi("/api/v1/admin/storefront-config", adminStorefrontConfigSchema); }
export function saveAdminStorefrontConfig(input: StorefrontMerchandising): Promise<AdminStorefrontConfig> { return requestAdminApi("/api/v1/admin/storefront-config", adminStorefrontConfigSchema, { body: JSON.stringify(input), method: "PUT" }); }

export async function listFeaturedCollections() {
  return requestAdminApi("/api/v1/collections", publicCollectionListSchema);
}

export async function searchFeaturedProducts(search: string) {
  const params = new URLSearchParams({ pageSize: "48", sort: "name-asc" });
  if (search.trim() !== "") params.set("q", search.trim());
  return requestAdminApi(`/api/v1/admin/storefront-config/featured-products?${params}`, publicProductListSchema);
}

export async function getFeaturedProductsByIds(ids: readonly string[]) {
  if (ids.length === 0) return [];
  const params = new URLSearchParams({
    ids: ids.join(","),
    pageSize: String(ids.length),
  });
  const result = await requestAdminApi(`/api/v1/products?${params}`, publicProductListSchema);
  return result.items;
}
export function getAdminSettings(): Promise<PrivateBrandSettings> { return requestAdminApi("/api/v1/admin/settings", privateBrandSettingsSchema); }
export function saveAdminSettings(input: PrivateBrandSettingsInput): Promise<PrivateBrandSettings> { return requestAdminApi("/api/v1/admin/settings", privateBrandSettingsSchema, { body: JSON.stringify(input), method: "PUT" }); }
export function importBrandConfiguration(input: BrandConfigurationDocument): Promise<PrivateBrandSettings> { return requestAdminApi("/api/v1/admin/settings/import", privateBrandSettingsSchema, { body: JSON.stringify(input), method: "POST" }); }
export async function downloadBrandConfiguration(): Promise<Readonly<{ blob: Blob; filename: string }>> { const response = await fetch(`${getApiBaseUrl()}/api/v1/admin/settings/export.json`, { credentials: "include", signal: AbortSignal.timeout(15_000) }); if (!response.ok) throw new AdminApiError(`Brand configuration export returned HTTP ${response.status}.`, { statusCode: response.status }); const payload: unknown = await response.clone().json(); brandConfigurationDocumentSchema.parse(payload); return { blob: await response.blob(), filename: "brand-configuration.json" }; }
export function dryRunProductCsv(csv: string): Promise<ProductCsvDryRunResult> { return requestAdminApi("/api/v1/admin/catalogue/products/import/dry-run", productCsvDryRunResultSchema, { body: JSON.stringify({ csv }), method: "POST" }); }
export function importProductCsv(csv: string, dryRunToken: string): Promise<ProductCsvImportResult> { return requestAdminApi("/api/v1/admin/catalogue/products/import", productCsvImportResultSchema, { body: JSON.stringify({ csv, dryRunToken }), method: "POST" }); }
export async function downloadProductCsv(): Promise<Readonly<{ blob: Blob; filename: string }>> { const response = await fetch(`${getApiBaseUrl()}/api/v1/admin/catalogue/products/export.csv`, { credentials: "include", signal: AbortSignal.timeout(30_000) }); if (!response.ok) throw new AdminApiError(`Product export returned HTTP ${response.status}.`, { statusCode: response.status }); const disposition = response.headers.get("content-disposition") ?? ""; return { blob: await response.blob(), filename: /filename="([^"]+)"/.exec(disposition)?.[1] ?? "products.csv" }; }
export function uploadAdminMedia(file: File, context: MediaUploadQuery["context"]): Promise<MediaAsset> { return requestAdminApi(`/api/v1/admin/media?context=${encodeURIComponent(context)}`, mediaAssetSchema, { body: file, headers: { "Content-Type": file.type || "application/octet-stream" }, method: "POST" }, 30_000); }
export function deleteAdminMedia(mediaAssetId: string): Promise<MediaDeleteResult> { return requestAdminApi(`/api/v1/admin/media/${encodeURIComponent(mediaAssetId)}`, mediaDeleteResultSchema, { method: "DELETE" }); }

export type HeroDestinationOption = Readonly<{
  href: string;
  id: string;
  label: string;
}>;

export type HeroEditorBootstrap = Readonly<{
  collectionDestinations: readonly HeroDestinationOption[];
  defaultSlides: readonly HeroSlideConfiguration[];
  productDestinations: readonly HeroDestinationOption[];
}>;

function configuredDefaultSlides(
  brand: Awaited<ReturnType<typeof getPublicStorefrontConfig>>["brand"],
  collections: readonly PublicCollectionSummary[],
  featuredProducts: readonly PublicProductCard[],
  bestSellers: readonly PublicProductCard[],
  newArrivals: readonly PublicProductCard[],
): readonly HeroSlideConfiguration[] {
  return createDefaultHomepageHeroSlides({
    bestSellers,
    brand,
    collections,
    featuredProducts,
    newArrivals,
  }).flatMap((slide, order) =>
    slide.image === undefined
      ? []
      : [
          {
            alt: slide.alt,
            ...(slide.ctaLabel === undefined
              ? {}
              : { ctaLabel: slide.ctaLabel }),
            ...(slide.description === undefined
              ? {}
              : { description: slide.description }),
            desktopImage: slide.image,
            enabled: true,
            ...(slide.eyebrow === undefined
              ? {}
              : { eyebrow: slide.eyebrow }),
            ...(slide.href === undefined ? {} : { href: slide.href }),
            id: slide.id,
            ...(slide.mobileImage === undefined
              ? {}
              : { mobileImage: slide.mobileImage }),
            order,
            ...(slide.secondaryCtaLabel === undefined
              ? {}
              : { secondaryCtaLabel: slide.secondaryCtaLabel }),
            ...(slide.secondaryHref === undefined
              ? {}
              : { secondaryHref: slide.secondaryHref }),
            ...(slide.title === undefined ? {} : { heading: slide.title }),
          },
        ],
  );
}

function getPublicStorefrontConfig() {
  return requestAdminApi("/api/v1/brand-config", publicStorefrontConfigSchema);
}

export async function getHeroEditorBootstrap(
  includeDefaultSlides: boolean,
): Promise<HeroEditorBootstrap> {
  const collectionsPromise = requestAdminApi(
    "/api/v1/collections",
    publicCollectionListSchema,
  );
  const productsPromise = requestAdminApi(
    "/api/v1/products?pageSize=48&sort=name-asc",
    publicProductListSchema,
  );

  if (!includeDefaultSlides) {
    const [collections, products] = await Promise.all([
      collectionsPromise,
      productsPromise,
    ]);
    return {
      collectionDestinations: collections.items.map((collection) => ({
        href: `/collections/${collection.slug}`,
        id: collection.collectionId,
        label: collection.name,
      })),
      defaultSlides: [],
      productDestinations: products.items.map((product) => ({
        href: `/products/${product.slug}`,
        id: product.productId,
        label: product.name,
      })),
    };
  }

  const [storefront, collections, featured, bestSellers, newArrivals, products] =
    await Promise.all([
      getPublicStorefrontConfig(),
      collectionsPromise,
      requestAdminApi(
        "/api/v1/products?featured=true&pageSize=4",
        publicProductListSchema,
      ),
      requestAdminApi(
        "/api/v1/products?badge=Bestseller&pageSize=4",
        publicProductListSchema,
      ),
      requestAdminApi(
        "/api/v1/products?badge=New&pageSize=4&sort=newest",
        publicProductListSchema,
      ),
      productsPromise,
    ]);

  return {
    collectionDestinations: collections.items.map((collection) => ({
      href: `/collections/${collection.slug}`,
      id: collection.collectionId,
      label: collection.name,
    })),
    defaultSlides: configuredDefaultSlides(
      storefront.brand,
      collections.items,
      featured.items,
      bestSellers.items,
      newArrivals.items,
    ),
    productDestinations: products.items.map((product) => ({
      href: `/products/${product.slug}`,
      id: product.productId,
      label: product.name,
    })),
  };
}

function orderQuery(query: AdminOrderExportQuery | AdminOrderListQuery): string {
  return new URLSearchParams({
    ...(query.q === undefined ? {} : { q: query.q }),
    ...(query.orderStatus === undefined ? {} : { orderStatus: query.orderStatus }),
    ...(query.paymentStatus === undefined ? {} : { paymentStatus: query.paymentStatus }),
    ...(query.fulfilmentStatus === undefined ? {} : { fulfilmentStatus: query.fulfilmentStatus }),
    ...( "page" in query ? { page: String(query.page), pageSize: String(query.pageSize) } : {}),
  }).toString();
}

export function listAdminOrders(query: AdminOrderListQuery): Promise<AdminOrderList> {
  return requestAdminApi(`/api/v1/admin/orders?${orderQuery(query)}`, adminOrderListSchema);
}

export function getAdminOrder(orderId: string): Promise<AdminOrderDetail> {
  return requestAdminApi(`/api/v1/admin/orders/${encodeURIComponent(orderId)}`, adminOrderDetailSchema);
}

function mutateAdminOrder(orderId: string, action: string,
  input: AdminOrderDemoActionBody | AdminOrderFulfilmentBody | AdminOrderNoteBody | AdminOrderStatusBody,
): Promise<AdminOrderMutationResult> {
  return requestAdminApi(`/api/v1/admin/orders/${encodeURIComponent(orderId)}/${action}`,
    adminOrderMutationResultSchema, { body: JSON.stringify(input), method: "POST" });
}

export function addAdminOrderNote(orderId: string, input: AdminOrderNoteBody) { return mutateAdminOrder(orderId, "notes", input); }
export function transitionAdminOrder(orderId: string, input: AdminOrderStatusBody) { return mutateAdminOrder(orderId, "status", input); }
export function transitionAdminOrderFulfilment(orderId: string, input: AdminOrderFulfilmentBody) { return mutateAdminOrder(orderId, "fulfilment", input); }
export function cancelAdminOrder(orderId: string, input: AdminOrderDemoActionBody) { return mutateAdminOrder(orderId, "cancel", input); }
export function refundAdminOrder(orderId: string, input: AdminOrderDemoActionBody) { return mutateAdminOrder(orderId, "refund", input); }

export async function downloadAdminOrdersCsv(query: AdminOrderExportQuery): Promise<Readonly<{ blob: Blob; filename: string }>> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/admin/orders/export.csv?${orderQuery(query)}`,
      { credentials: "include", signal: AbortSignal.timeout(15_000) });
  } catch (error: unknown) {
    throw new AdminApiError("The order export could not reach its API.", { cause: error });
  }
  if (!response.ok) throw new AdminApiError(`The order export returned HTTP ${response.status}.`, { statusCode: response.status });
  const disposition = response.headers.get("content-disposition") ?? "";
  return { blob: await response.blob(), filename: /filename="([^"]+)"/.exec(disposition)?.[1] ?? "orders.csv" };
}

function inventoryQuery(
  query: AdminInventoryExportQuery | AdminInventoryListQuery,
): string {
  const parameters = new URLSearchParams({
    ...(query.q === undefined ? {} : { q: query.q }),
    ...(query.stockStatus === undefined ? {} : { stockStatus: query.stockStatus }),
    ...("page" in query
      ? { page: String(query.page), pageSize: String(query.pageSize) }
      : {}),
  });
  return parameters.toString();
}

export function listAdminInventory(
  query: AdminInventoryListQuery,
): Promise<AdminInventoryList> {
  return requestAdminApi(
    `/api/v1/admin/inventory?${inventoryQuery(query)}`,
    adminInventoryListSchema,
  );
}

export function getAdminInventoryItem(
  inventoryItemId: string,
): Promise<AdminInventoryItem> {
  return requestAdminApi(
    `/api/v1/admin/inventory/${encodeURIComponent(inventoryItemId)}`,
    adminInventoryItemSchema,
  );
}

export function listAdminInventoryMovements(
  inventoryItemId: string,
  query: AdminInventoryMovementListQuery,
): Promise<AdminInventoryMovementList> {
  const parameters = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    ...(query.type === undefined ? {} : { type: query.type }),
  });
  return requestAdminApi(
    `/api/v1/admin/inventory/${encodeURIComponent(inventoryItemId)}/movements?${parameters.toString()}`,
    adminInventoryMovementListSchema,
  );
}

export function adjustAdminInventory(
  inventoryItemId: string,
  input: AdminInventoryAdjustmentBody,
): Promise<AdminInventoryMutationResult> {
  return requestAdminApi(
    `/api/v1/admin/inventory/${encodeURIComponent(inventoryItemId)}/adjustments`,
    adminInventoryMutationResultSchema,
    { body: JSON.stringify(input), method: "POST" },
  );
}

export function setAdminInventoryThreshold(
  inventoryItemId: string,
  input: AdminInventoryThresholdBody,
): Promise<AdminInventoryMutationResult> {
  return requestAdminApi(
    `/api/v1/admin/inventory/${encodeURIComponent(inventoryItemId)}/threshold`,
    adminInventoryMutationResultSchema,
    { body: JSON.stringify(input), method: "PATCH" },
  );
}

export async function downloadAdminInventoryCsv(
  query: AdminInventoryExportQuery,
): Promise<Readonly<{ blob: Blob; filename: string }>> {
  let response: Response;
  try {
    response = await fetch(
      `${getApiBaseUrl()}/api/v1/admin/inventory/export.csv?${inventoryQuery(query)}`,
      { credentials: "include", signal: AbortSignal.timeout(15_000) },
    );
  } catch (error: unknown) {
    throw new AdminApiError("The inventory export could not reach its API.", {
      cause: error,
    });
  }
  if (!response.ok) {
    throw new AdminApiError(`The inventory export returned HTTP ${response.status}.`, {
      statusCode: response.status,
    });
  }
  const disposition = response.headers.get("content-disposition") ?? "";
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "inventory.csv";
  return { blob: await response.blob(), filename };
}

function catalogueQuery(query: AdminCatalogueListQuery): string {
  const parameters = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    ...(query.q === undefined ? {} : { q: query.q }),
    ...(query.status === undefined ? {} : { status: query.status }),
  });
  return parameters.toString();
}

export function listAdminProducts(
  query: AdminCatalogueListQuery,
): Promise<AdminProductList> {
  return requestAdminApi(
    `/api/v1/admin/catalogue/products?${catalogueQuery(query)}`,
    adminProductListSchema,
  );
}

export function listAdminCollections(
  query: AdminCatalogueListQuery,
): Promise<AdminCollectionList> {
  return requestAdminApi(
    `/api/v1/admin/catalogue/collections?${catalogueQuery(query)}`,
    adminCollectionListSchema,
  );
}

export function getAdminCollectionOptions(): Promise<AdminCollectionOptions> {
  return requestAdminApi(
    "/api/v1/admin/catalogue/collection-options",
    adminCollectionOptionsSchema,
  );
}

export function getAdminProduct(entityId: string): Promise<AdminProductView> {
  return requestAdminApi(
    `/api/v1/admin/catalogue/products/${encodeURIComponent(entityId)}`,
    adminProductViewSchema,
  );
}

export function getAdminCollection(entityId: string): Promise<AdminCollectionView> {
  return requestAdminApi(
    `/api/v1/admin/catalogue/collections/${encodeURIComponent(entityId)}`,
    adminCollectionViewSchema,
  );
}

export function saveAdminProduct(
  input: AdminProductInput,
  entityId?: string,
): Promise<AdminProductView> {
  return requestAdminApi(
    entityId === undefined
      ? "/api/v1/admin/catalogue/products"
      : `/api/v1/admin/catalogue/products/${encodeURIComponent(entityId)}`,
    adminProductViewSchema,
    {
      body: JSON.stringify(input),
      method: entityId === undefined ? "POST" : "PUT",
    },
  );
}

export function saveAdminCollection(
  input: AdminCollectionInput,
  entityId?: string,
): Promise<AdminCollectionView> {
  return requestAdminApi(
    entityId === undefined
      ? "/api/v1/admin/catalogue/collections"
      : `/api/v1/admin/catalogue/collections/${encodeURIComponent(entityId)}`,
    adminCollectionViewSchema,
    {
      body: JSON.stringify(input),
      method: entityId === undefined ? "POST" : "PUT",
    },
  );
}

export function transitionAdminProduct(
  entityId: string,
  targetStatus: "archived" | "draft" | "published",
): Promise<AdminProductView> {
  return requestAdminApi(
    `/api/v1/admin/catalogue/products/${encodeURIComponent(entityId)}/lifecycle`,
    adminProductViewSchema,
    { body: JSON.stringify({ targetStatus }), method: "POST" },
  );
}

export function transitionAdminCollection(
  entityId: string,
  targetStatus: "archived" | "draft" | "published",
): Promise<AdminCollectionView> {
  return requestAdminApi(
    `/api/v1/admin/catalogue/collections/${encodeURIComponent(entityId)}/lifecycle`,
    adminCollectionViewSchema,
    { body: JSON.stringify({ targetStatus }), method: "POST" },
  );
}

export function duplicateAdminProduct(entityId: string): Promise<AdminProductView> {
  return requestAdminApi(
    `/api/v1/admin/catalogue/products/${encodeURIComponent(entityId)}/duplicate`,
    adminProductViewSchema,
    { body: "{}", method: "POST" },
  );
}

export function logoutAdmin(): Promise<AdminLogoutResult> {
  return requestAdminApi(
    "/api/v1/admin/auth/logout",
    adminLogoutResultSchema,
    { body: "{}", method: "POST" },
  );
}

export function rotateAdminSession(): Promise<AdminSessionView> {
  return requestAdminApi(
    "/api/v1/admin/auth/rotate",
    adminSessionViewSchema,
    { body: "{}", method: "POST" },
  );
}

export function revokeOtherAdminSessions(): Promise<AdminRevokeOtherSessionsResult> {
  return requestAdminApi(
    "/api/v1/admin/auth/sessions/revoke-others",
    adminRevokeOtherSessionsResultSchema,
    { body: "{}", method: "POST" },
  );
}

function reportQuery(query: AdminReportListQuery): string {
  return new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    ...(query.status === undefined ? {} : { status: query.status }),
    ...(query.type === undefined ? {} : { type: query.type }),
  }).toString();
}

export function listAdminReports(query: AdminReportListQuery): Promise<AdminReportList> {
  return requestAdminApi(`/api/v1/admin/reports?${reportQuery(query)}`, adminReportListSchema);
}

export function getAdminReport(reportId: string): Promise<AdminReport> {
  return requestAdminApi(`/api/v1/admin/reports/${encodeURIComponent(reportId)}`, adminReportSchema);
}

export function generateAdminReport(input: AdminReportGenerateBody): Promise<AdminReport> {
  return requestAdminApi("/api/v1/admin/reports/generate", adminReportSchema, { body: JSON.stringify(input), method: "POST" });
}

export function regenerateAdminReport(reportId: string): Promise<AdminReport> {
  return requestAdminApi(`/api/v1/admin/reports/${encodeURIComponent(reportId)}/regenerate`, adminReportSchema, { body: "{}", method: "POST" });
}

export function getAdminAutomationStatus(): Promise<AdminAutomationStatus> {
  return requestAdminApi("/api/v1/admin/automation/status", adminAutomationStatusSchema);
}

export function listAdminReportDeliveries(reportId: string): Promise<ReportDeliveryList> {
  return requestAdminApi(`/api/v1/admin/reports/${encodeURIComponent(reportId)}/deliveries`, reportDeliveryListSchema);
}

export function deliverAdminReport(reportId: string, idempotencyKey: string, resend: boolean): Promise<ReportDeliveryResult> {
  return requestAdminApi(`/api/v1/admin/reports/${encodeURIComponent(reportId)}/${resend ? "resend" : "deliver"}`, reportDeliveryResultSchema, { body: JSON.stringify({ idempotencyKey }), method: "POST" });
}

export async function downloadAdminReportPdf(reportId: string): Promise<Readonly<{ blob: Blob; filename: string }>> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/admin/reports/${encodeURIComponent(reportId)}/download`, { credentials: "include", signal: AbortSignal.timeout(30_000) });
  } catch (error: unknown) {
    throw new AdminApiError("The report download could not reach its API.", { cause: error });
  }
  if (!response.ok) throw new AdminApiError(`The report download returned HTTP ${response.status}.`, { statusCode: response.status });
  const disposition = response.headers.get("content-disposition") ?? "";
  return { blob: await response.blob(), filename: /filename="([^"]+)"/.exec(disposition)?.[1] ?? "business-report.pdf" };
}

export function getDemoControlStatus(): Promise<DemoControlStatus> {
  return requestAdminApi("/api/v1/admin/demo", demoControlStatusSchema);
}

export function runDemoSimulation(input: DemoSimulationBody): Promise<DemoSimulationResult> {
  return requestAdminApi("/api/v1/admin/demo/simulate", demoSimulationResultSchema, { body: JSON.stringify(input), method: "POST" });
}

export function resetDemoSimulation(input: DemoResetBody): Promise<DemoResetResult> {
  return requestAdminApi("/api/v1/admin/demo/reset", demoResetResultSchema, { body: JSON.stringify(input), method: "POST" });
}
