import { Router } from "express";

import { BrandConfigService } from "../services/brand-config-service.js";
import type { PublicBrandConfigLoader } from "../services/brand-config-service.js";
import { createBrandConfigRouter } from "./brand-config-routes.js";
import { createHealthRouter } from "./health-routes.js";
import { testRouter } from "./test-routes.js";

type ApiRouterOptions = Readonly<{
  databaseReadinessProbe: () => boolean;
  demoMode: boolean;
  enableTestRoutes?: boolean;
  loadBrandConfig?: PublicBrandConfigLoader;
}>;

export function createApiRouter(options: ApiRouterOptions): Router {
  const router = Router();
  const brandConfigService = new BrandConfigService();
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

  if (options.enableTestRoutes === true) {
    router.use("/__test__", testRouter);
  }

  return router;
}
