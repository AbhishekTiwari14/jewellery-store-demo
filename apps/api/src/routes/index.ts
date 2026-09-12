import { Router } from "express";
import type { Logger } from "pino";

import { CatalogueService } from "../services/catalogue-service.js";
import type { PublicCatalogueServicePort } from "../services/catalogue-service.js";
import { CartService } from "../services/cart-service.js";
import type { CartServicePort } from "../services/cart-service.js";
import { CheckoutService } from "../services/checkout-service.js";
import type { CheckoutServicePort } from "../services/checkout-service.js";
import { InventoryService } from "../services/inventory-service.js";
import type { InventoryServicePort } from "../services/inventory-service.js";
import { AdminAuthService } from "../services/admin-auth-service.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import { AdminOverviewService } from "../services/admin-overview-service.js";
import type { AdminOverviewServicePort } from "../services/admin-overview-service.js";
import { AdminCatalogueService } from "../services/admin-catalogue-service.js";
import type { AdminCatalogueServicePort } from "../services/admin-catalogue-service.js";
import { CatalogueTransferService, type CatalogueTransferServicePort } from "../services/catalogue-transfer-service.js";
import { AdminInventoryService } from "../services/admin-inventory-service.js";
import type { AdminInventoryServicePort } from "../services/admin-inventory-service.js";
import { AdminBusinessService, type AdminBusinessServicePort } from "../services/admin-business-service.js";
import { AdminOrderService } from "../services/admin-order-service.js";
import type { AdminOrderServicePort } from "../services/admin-order-service.js";
import { AnalyticsService, type AnalyticsServicePort } from "../services/analytics-service.js";
import { AdminAnalyticsService, type AdminAnalyticsServicePort } from "../services/admin-analytics-service.js";
import { AdminInsightService, type AdminInsightServicePort } from "../services/admin-insight-service.js";
import { AdminReportService, type AdminReportServicePort } from "../services/admin-report-service.js";
import { ReportDeliveryService, type ReportDeliveryServicePort } from "../services/report-delivery-service.js";
import { CronService, type CronServicePort } from "../services/cron-service.js";
import { DemoSimulationService, type DemoSimulationServicePort } from "../services/demo-simulation-service.js";
import { MediaService, type MediaServicePort } from "../services/media-service.js";
import { CloudinaryStorageProvider } from "../services/storage-provider.js";
import { BrandConfigService } from "../services/brand-config-service.js";
import type { PublicBrandConfigLoader } from "../services/brand-config-service.js";
import {
  StorefrontConfigService,
  type PublicStorefrontMerchandisingLoader,
  type StorefrontConfigServicePort,
} from "../services/storefront-config-service.js";
import {
  ConsoleEmailProvider,
  ResendEmailProvider,
  type EmailProvider,
} from "../services/email-provider.js";
import { OrderExperienceService } from "../services/order-experience-service.js";
import { MixpanelNodeAdapter } from "../services/mixpanel-node-adapter.js";
import { RazorpayPaymentProvider } from "../services/payment-provider.js";
import { createAnalyticsRouter } from "./analytics-routes.js";
import { createAdminAnalyticsRouter } from "./admin-analytics-routes.js";
import { createAdminInsightRouter } from "./admin-insight-routes.js";
import { createAdminReportRouter } from "./admin-report-routes.js";
import { createBrandConfigRouter } from "./brand-config-routes.js";
import { createCatalogueRouter } from "./catalogue-routes.js";
import { createCartRouter } from "./cart-routes.js";
import { createCheckoutRouter } from "./checkout-routes.js";
import { createHealthRouter } from "./health-routes.js";
import { createInventoryRouter } from "./inventory-routes.js";
import { createOrderExperienceRouter } from "./order-experience-routes.js";
import { createAdminAuthRouter } from "./admin-auth-routes.js";
import { createAdminOverviewRouter } from "./admin-overview-routes.js";
import { createAdminCatalogueRouter } from "./admin-catalogue-routes.js";
import { createAdminInventoryRouter } from "./admin-inventory-routes.js";
import { createAdminBusinessRouter } from "./admin-business-routes.js";
import { createAdminOrderRouter } from "./admin-order-routes.js";
import { createAdminAutomationRouter, createCronRouter } from "./cron-routes.js";
import { createDemoSimulationRouter } from "./demo-simulation-routes.js";
import { createMediaRouter } from "./media-routes.js";
import { createStorefrontConfigRouter } from "./storefront-config-routes.js";
import { testRouter } from "./test-routes.js";

type ApiRouterOptions = Readonly<{
  databaseReadinessProbe: () => boolean;
  adminAuthService?: AdminAuthServicePort;
  adminOverviewService?: AdminOverviewServicePort;
  adminCatalogueService?: AdminCatalogueServicePort;
  catalogueTransferService?: CatalogueTransferServicePort;
  adminInventoryService?: AdminInventoryServicePort;
  adminBusinessService?: AdminBusinessServicePort;
  adminOrderService?: AdminOrderServicePort;
  analyticsService?: AnalyticsServicePort;
  adminAnalyticsService?: AdminAnalyticsServicePort;
  adminInsightService?: AdminInsightServicePort;
  adminReportService?: AdminReportServicePort;
  reportDeliveryService?: ReportDeliveryServicePort;
  catalogueService?: PublicCatalogueServicePort;
  cartService?: CartServicePort;
  checkoutService?: CheckoutServicePort;
  cloudinaryApiKey?: string;
  cloudinaryApiSecret?: string;
  cloudinaryCloudName?: string;
  cronSecret?: string;
  cronService?: CronServicePort;
  demoMode: boolean;
  paymentMode: "demo" | "razorpay_test";
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  demoSimulationService?: DemoSimulationServicePort;
  emailProvider?: EmailProvider;
  enableTestRoutes?: boolean;
  inventoryService?: InventoryServicePort;
  loadBrandConfig?: PublicBrandConfigLoader;
  loadStorefrontMerchandising?: PublicStorefrontMerchandisingLoader;
  logger: Logger;
  mediaService?: MediaServicePort;
  storefrontConfigService?: StorefrontConfigServicePort;
  mixpanelToken?: string;
  orderAccessTokenSecret: string;
  production: boolean;
  resendApiKey?: string;
  resendFromEmail?: string;
  storefrontUrl: string;
}>;

export function createApiRouter(options: ApiRouterOptions): Router {
  const router = Router();
  const adminAuthService = options.adminAuthService ?? new AdminAuthService();
  const adminOverviewService =
    options.adminOverviewService ?? new AdminOverviewService();
  const adminCatalogueService =
    options.adminCatalogueService ?? new AdminCatalogueService();
  const catalogueTransferService = options.catalogueTransferService ?? new CatalogueTransferService(undefined, adminCatalogueService);
  const inventoryService = options.inventoryService ?? new InventoryService();
  const adminInventoryService =
    options.adminInventoryService ??
    new AdminInventoryService({ inventoryService });
  const adminOrderService = options.adminOrderService ?? new AdminOrderService(options.demoMode, { inventoryService });
  const adminBusinessService = options.adminBusinessService ?? new AdminBusinessService();
  const analyticsService =
    options.analyticsService ??
    new AnalyticsService({
      logger: options.logger,
      ...(options.mixpanelToken === undefined
        ? {}
        : { forwarder: new MixpanelNodeAdapter(options.mixpanelToken) }),
    });
  const adminAnalyticsService =
    options.adminAnalyticsService ?? new AdminAnalyticsService();
  const adminInsightService =
    options.adminInsightService ?? new AdminInsightService({ analytics: adminAnalyticsService });
  const adminReportService = options.adminReportService ?? new AdminReportService({ analytics: adminAnalyticsService, insights: adminInsightService });
  const brandConfigService = new BrandConfigService();
  const storefrontConfigService =
    options.storefrontConfigService ??
    new StorefrontConfigService(undefined, options.logger);
  const catalogueService = options.catalogueService ?? new CatalogueService();
  const cartService = options.cartService ?? new CartService();
  const emailProvider =
    options.emailProvider ??
    (options.resendApiKey !== undefined && options.resendFromEmail !== undefined
      ? new ResendEmailProvider({
          apiKey: options.resendApiKey,
          fromEmail: options.resendFromEmail,
        })
      : new ConsoleEmailProvider(options.logger));
  const reportDeliveryService = options.reportDeliveryService ?? new ReportDeliveryService({ emailProvider });
  const cronService = options.cronService ?? new CronService({ analytics: adminAnalyticsService, cronEnabled: options.cronSecret !== undefined, delivery: reportDeliveryService, inventory: inventoryService, reports: adminReportService });
  const demoSimulationService = options.demoSimulationService ?? new DemoSimulationService(options.demoMode, { analytics: adminAnalyticsService, insights: adminInsightService, inventory: inventoryService, reports: adminReportService });
  const storage = options.cloudinaryCloudName !== undefined && options.cloudinaryApiKey !== undefined && options.cloudinaryApiSecret !== undefined ? new CloudinaryStorageProvider({ apiKey: options.cloudinaryApiKey, apiSecret: options.cloudinaryApiSecret, cloudName: options.cloudinaryCloudName }) : null;
  const mediaService = options.mediaService ?? new MediaService(storage);
  const orderExperienceService = new OrderExperienceService({
    emailProvider,
    logger: options.logger,
    storefrontUrl: options.storefrontUrl,
    tokenSecret: options.orderAccessTokenSecret,
  });
  const checkoutService =
    options.checkoutService ??
    new CheckoutService(options.demoMode, {
      analyticsService,
      orderExperienceService,
      paymentMode: options.paymentMode,
      ...(options.paymentMode === "razorpay_test" && options.razorpayKeyId !== undefined && options.razorpayKeySecret !== undefined
        ? { paymentProvider: new RazorpayPaymentProvider({ keyId: options.razorpayKeyId, keySecret: options.razorpayKeySecret }) }
        : {}),
    });
  const loadBrandConfig =
    options.loadBrandConfig ??
    (() => brandConfigService.getPublicBrandConfig());
  const loadStorefrontMerchandising =
    options.loadStorefrontMerchandising ??
    ((brand) => storefrontConfigService.getPublicConfiguration(brand));

  router.use(createHealthRouter(options.databaseReadinessProbe));
  router.use(createCronRouter(options.cronSecret, cronService));
  router.use(createAnalyticsRouter(analyticsService));
  router.use(createAdminAuthRouter(adminAuthService));
  router.use(createAdminAnalyticsRouter(adminAuthService, adminAnalyticsService));
  router.use(createAdminInsightRouter(adminAuthService, adminInsightService));
  router.use(createAdminReportRouter(adminAuthService, adminReportService, reportDeliveryService));
  router.use(createAdminAutomationRouter(adminAuthService, cronService));
  if (options.demoMode) router.use(createDemoSimulationRouter(adminAuthService, demoSimulationService));
  router.use(createMediaRouter(adminAuthService, mediaService));
  router.use(
    createStorefrontConfigRouter(adminAuthService, storefrontConfigService, catalogueService),
  );
  router.use(
    createAdminOverviewRouter(adminAuthService, adminOverviewService),
  );
  router.use(
    createAdminCatalogueRouter(adminAuthService, adminCatalogueService, catalogueTransferService),
  );
  router.use(
    createAdminInventoryRouter(adminAuthService, adminInventoryService),
  );
  router.use(createAdminOrderRouter(adminAuthService, adminOrderService));
  router.use(createAdminBusinessRouter(adminAuthService, adminBusinessService));
  router.use(
    createBrandConfigRouter({
      demoMode: options.demoMode,
      paymentMode: options.paymentMode,
      loadBrandConfig,
      loadMerchandisingConfig: loadStorefrontMerchandising,
    }),
  );
  router.use(createCatalogueRouter(catalogueService));
  router.use(createCartRouter(cartService, options.production));
  router.use(createCheckoutRouter(checkoutService));
  router.use(createOrderExperienceRouter(orderExperienceService));
  router.use(createInventoryRouter(inventoryService));

  if (options.enableTestRoutes === true) {
    router.use("/__test__", testRouter);
  }

  return router;
}
