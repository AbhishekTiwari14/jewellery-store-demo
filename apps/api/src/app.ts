import { ERROR_CODES } from "@jewellery/contracts";
import cors, { type CorsOptions } from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import type { Logger } from "pino";

import { environment, type ApiEnvironment } from "./config/env.js";
import { createRazorpayWebhook } from "./controllers/razorpay-webhook-controller.js";
import { isDatabaseConnected } from "./db/connection.js";
import { AppError } from "./errors/app-error.js";
import { createLogger, logger } from "./lib/logger.js";
import { errorMiddleware } from "./middleware/error-handler.js";
import { createMethodNotAllowedHandler } from "./middleware/method-not-allowed.js";
import { notFoundMiddleware } from "./middleware/not-found.js";
import { createApiRateLimiter } from "./middleware/rate-limiter.js";
import { razorpayRawBodyParser } from "./middleware/razorpay-raw-body.js";
import { createRequestLogger } from "./middleware/request-logger.js";
import {
  healthRequestHandlers,
} from "./routes/health-routes.js";
import { createApiRouter } from "./routes/index.js";
import type { PublicBrandConfigLoader } from "./services/brand-config-service.js";
import type {
  PublicStorefrontMerchandisingLoader,
  StorefrontConfigServicePort,
} from "./services/storefront-config-service.js";
import type { PublicCatalogueServicePort } from "./services/catalogue-service.js";
import type { CartServicePort } from "./services/cart-service.js";
import type { CheckoutServicePort } from "./services/checkout-service.js";
import type { InventoryServicePort } from "./services/inventory-service.js";
import type { EmailProvider } from "./services/email-provider.js";
import type { AdminAuthServicePort } from "./services/admin-auth-service.js";
import type { AdminOverviewServicePort } from "./services/admin-overview-service.js";
import type { AdminCatalogueServicePort } from "./services/admin-catalogue-service.js";
import type { CatalogueTransferServicePort } from "./services/catalogue-transfer-service.js";
import type { AdminInventoryServicePort } from "./services/admin-inventory-service.js";
import type { AdminOrderServicePort } from "./services/admin-order-service.js";
import type { AdminBusinessServicePort } from "./services/admin-business-service.js";
import type { AnalyticsServicePort } from "./services/analytics-service.js";
import type { AdminAnalyticsServicePort } from "./services/admin-analytics-service.js";
import type { AdminInsightServicePort } from "./services/admin-insight-service.js";
import type { AdminReportServicePort } from "./services/admin-report-service.js";
import type { ReportDeliveryServicePort } from "./services/report-delivery-service.js";
import type { CronServicePort } from "./services/cron-service.js";
import type { DemoSimulationServicePort } from "./services/demo-simulation-service.js";
import type { MediaServicePort } from "./services/media-service.js";
import { RazorpayWebhookService, type RazorpayWebhookServicePort } from "./services/razorpay-webhook-service.js";

type CreateAppOptions = Readonly<{
  adminAuthService?: AdminAuthServicePort;
  adminOverviewService?: AdminOverviewServicePort;
  adminCatalogueService?: AdminCatalogueServicePort;
  catalogueTransferService?: CatalogueTransferServicePort;
  adminInventoryService?: AdminInventoryServicePort;
  adminOrderService?: AdminOrderServicePort;
  adminBusinessService?: AdminBusinessServicePort;
  analyticsService?: AnalyticsServicePort;
  adminAnalyticsService?: AdminAnalyticsServicePort;
  adminInsightService?: AdminInsightServicePort;
  adminReportService?: AdminReportServicePort;
  reportDeliveryService?: ReportDeliveryServicePort;
  databaseReadinessProbe?: () => boolean;
  catalogueService?: PublicCatalogueServicePort;
  cartService?: CartServicePort;
  checkoutService?: CheckoutServicePort;
  cronService?: CronServicePort;
  demoSimulationService?: DemoSimulationServicePort;
  enableTestRoutes?: boolean;
  emailProvider?: EmailProvider;
  inventoryService?: InventoryServicePort;
  loadBrandConfig?: PublicBrandConfigLoader;
  loadStorefrontMerchandising?: PublicStorefrontMerchandisingLoader;
  mediaService?: MediaServicePort;
  storefrontConfigService?: StorefrontConfigServicePort;
  logger?: Logger;
  razorpayWebhookService?: RazorpayWebhookServicePort;
}>;

function createCorsOptions(config: ApiEnvironment): CorsOptions {
  const allowedOrigins = new Set(config.corsAllowedOrigins);

  return {
    credentials: true,
    exposedHeaders: ["Content-Disposition"],
    origin: (origin, callback) => {
      if (origin === undefined || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      callback(
        new AppError({
          code: ERROR_CODES.FORBIDDEN,
          message: "Request origin is not allowed.",
          statusCode: 403,
        }),
      );
    },
  };
}

export function createApp(
  config: ApiEnvironment = environment,
  options: CreateAppOptions = {},
): Express {
  const app = express();
  const appLogger = options.logger ?? createLogger(config);
  const apiRateLimiter = createApiRateLimiter(config);
  const databaseReadinessProbe =
    options.databaseReadinessProbe ?? isDatabaseConnected;
  const razorpayWebhookService = options.razorpayWebhookService ?? new RazorpayWebhookService(config.razorpayWebhookSecret);

  app.set("trust proxy", config.trustProxyHops);
  app.disable("x-powered-by");
  app.use(createRequestLogger(appLogger));
  app.use(helmet());
  app.use(cors(createCorsOptions(config)));
  app.use("/health", apiRateLimiter);
  app.use("/api/v1", apiRateLimiter);

  app.post(
    "/api/v1/webhooks/razorpay",
    razorpayRawBodyParser,
    createRazorpayWebhook(razorpayWebhookService),
  );
  app.all(
    "/api/v1/webhooks/razorpay",
    createMethodNotAllowedHandler(["POST"]),
  );

  app.use(express.json({ limit: "1mb" }));

  app.get("/health", ...healthRequestHandlers);
  app.use(
    "/api/v1",
    createApiRouter({
      ...(options.adminAuthService === undefined
        ? {}
        : { adminAuthService: options.adminAuthService }),
      ...(options.adminOverviewService === undefined
        ? {}
        : { adminOverviewService: options.adminOverviewService }),
      ...(options.adminCatalogueService === undefined
        ? {}
        : { adminCatalogueService: options.adminCatalogueService }),
      ...(options.catalogueTransferService === undefined ? {} : { catalogueTransferService: options.catalogueTransferService }),
      ...(options.adminInventoryService === undefined
        ? {}
        : { adminInventoryService: options.adminInventoryService }),
      ...(options.adminOrderService === undefined
        ? {}
        : { adminOrderService: options.adminOrderService }),
      ...(options.adminBusinessService === undefined ? {} : { adminBusinessService: options.adminBusinessService }),
      ...(options.analyticsService === undefined
        ? {}
        : { analyticsService: options.analyticsService }),
      ...(options.adminAnalyticsService === undefined
        ? {}
        : { adminAnalyticsService: options.adminAnalyticsService }),
      ...(options.adminInsightService === undefined
        ? {}
        : { adminInsightService: options.adminInsightService }),
      ...(options.adminReportService === undefined
        ? {}
        : { adminReportService: options.adminReportService }),
      ...(options.reportDeliveryService === undefined
        ? {}
        : { reportDeliveryService: options.reportDeliveryService }),
      databaseReadinessProbe,
      ...(config.cloudinaryApiKey === undefined ? {} : { cloudinaryApiKey: config.cloudinaryApiKey }),
      ...(config.cloudinaryApiSecret === undefined ? {} : { cloudinaryApiSecret: config.cloudinaryApiSecret }),
      ...(config.cloudinaryCloudName === undefined ? {} : { cloudinaryCloudName: config.cloudinaryCloudName }),
      ...(config.cronSecret === undefined ? {} : { cronSecret: config.cronSecret }),
      ...(options.cronService === undefined ? {} : { cronService: options.cronService }),
      ...(options.demoSimulationService === undefined ? {} : { demoSimulationService: options.demoSimulationService }),
      demoMode: config.demoMode,
      paymentMode: config.paymentMode,
      ...(config.razorpayKeyId === undefined ? {} : { razorpayKeyId: config.razorpayKeyId }),
      ...(config.razorpayKeySecret === undefined ? {} : { razorpayKeySecret: config.razorpayKeySecret }),
      logger: appLogger,
      ...(config.mixpanelToken === undefined
        ? {}
        : { mixpanelToken: config.mixpanelToken }),
      orderAccessTokenSecret: config.orderAccessTokenSecret,
      production: config.nodeEnvironment === "production",
      storefrontUrl: config.storefrontUrl,
      ...(options.cartService === undefined
        ? {}
        : { cartService: options.cartService }),
      ...(options.catalogueService === undefined
        ? {}
        : { catalogueService: options.catalogueService }),
      ...(options.checkoutService === undefined
        ? {}
        : { checkoutService: options.checkoutService }),
      ...(options.enableTestRoutes === true ? { enableTestRoutes: true } : {}),
      ...(options.emailProvider === undefined
        ? {}
        : { emailProvider: options.emailProvider }),
      ...(options.inventoryService === undefined
        ? {}
        : { inventoryService: options.inventoryService }),
      ...(options.loadBrandConfig === undefined
        ? {}
        : { loadBrandConfig: options.loadBrandConfig }),
      ...(options.loadStorefrontMerchandising === undefined
        ? {}
        : {
            loadStorefrontMerchandising:
              options.loadStorefrontMerchandising,
          }),
      ...(options.mediaService === undefined ? {} : { mediaService: options.mediaService }),
      ...(options.storefrontConfigService === undefined
        ? {}
        : { storefrontConfigService: options.storefrontConfigService }),
      ...(config.resendApiKey === undefined
        ? {}
        : { resendApiKey: config.resendApiKey }),
      ...(config.resendFromEmail === undefined
        ? {}
        : { resendFromEmail: config.resendFromEmail }),
    }),
  );

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}

export const app = createApp(environment, { logger });
