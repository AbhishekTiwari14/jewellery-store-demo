import { noQueryParametersSchema } from "@jewellery/contracts";
import { Router } from "express";

import { createGetBrandConfig } from "../controllers/brand-config-controller.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { PublicBrandConfigLoader } from "../services/brand-config-service.js";

type BrandConfigRouterOptions = Readonly<{
  demoMode: boolean;
  loadBrandConfig: PublicBrandConfigLoader;
}>;

export function createBrandConfigRouter(
  options: BrandConfigRouterOptions,
): Router {
  const router = Router();

  router.get(
    "/brand-config",
    validateRequest({ query: noQueryParametersSchema }),
    createGetBrandConfig(options.loadBrandConfig, options.demoMode),
  );

  return router;
}
