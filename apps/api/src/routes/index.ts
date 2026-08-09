import { Router } from "express";

import { CatalogueService } from "../services/catalogue-service.js";
import type { PublicCatalogueServicePort } from "../services/catalogue-service.js";
import { CartService } from "../services/cart-service.js";
import type { CartServicePort } from "../services/cart-service.js";
import { BrandConfigService } from "../services/brand-config-service.js";
import type { PublicBrandConfigLoader } from "../services/brand-config-service.js";
import { createBrandConfigRouter } from "./brand-config-routes.js";
import { createCatalogueRouter } from "./catalogue-routes.js";
import { createCartRouter } from "./cart-routes.js";
import { createHealthRouter } from "./health-routes.js";
import { testRouter } from "./test-routes.js";

type ApiRouterOptions = Readonly<{
  databaseReadinessProbe: () => boolean;
  catalogueService?: PublicCatalogueServicePort;
  cartService?: CartServicePort;
  demoMode: boolean;
  enableTestRoutes?: boolean;
  loadBrandConfig?: PublicBrandConfigLoader;
  production: boolean;
}>;

export function createApiRouter(options: ApiRouterOptions): Router {
  const router = Router();
  const brandConfigService = new BrandConfigService();
  const catalogueService = options.catalogueService ?? new CatalogueService();
  const cartService = options.cartService ?? new CartService();
  const loadBrandConfig =
    options.loadBrandConfig ??
    (() => brandConfigService.getPublicBrandConfig());

  router.use(createHealthRouter(options.databaseReadinessProbe));
  router.use(
    createBrandConfigRouter({
      demoMode: options.demoMode,
      loadBrandConfig,
    }),
  );
  router.use(createCatalogueRouter(catalogueService));
  router.use(createCartRouter(cartService, options.production));

  if (options.enableTestRoutes === true) {
    router.use("/__test__", testRouter);
  }

  return router;
}
