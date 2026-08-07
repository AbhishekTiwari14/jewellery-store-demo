import { Router } from "express";

import { CatalogueService } from "../services/catalogue-service.js";
import type { PublicCatalogueServicePort } from "../services/catalogue-service.js";
import { BrandConfigService } from "../services/brand-config-service.js";
import type { PublicBrandConfigLoader } from "../services/brand-config-service.js";
import { createBrandConfigRouter } from "./brand-config-routes.js";
import { createCatalogueRouter } from "./catalogue-routes.js";
import { createHealthRouter } from "./health-routes.js";
import { testRouter } from "./test-routes.js";

type ApiRouterOptions = Readonly<{
  databaseReadinessProbe: () => boolean;
  catalogueService?: PublicCatalogueServicePort;
  demoMode: boolean;
  enableTestRoutes?: boolean;
  loadBrandConfig?: PublicBrandConfigLoader;
}>;

export function createApiRouter(options: ApiRouterOptions): Router {
  const router = Router();
  const brandConfigService = new BrandConfigService();
  const catalogueService = options.catalogueService ?? new CatalogueService();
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

  if (options.enableTestRoutes === true) {
    router.use("/__test__", testRouter);
  }

  return router;
}
