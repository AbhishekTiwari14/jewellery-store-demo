import { noQueryParametersSchema } from "@jewellery/contracts";
import { Router } from "express";

import { createGetBrandConfig } from "../controllers/brand-config-controller.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { PublicBrandConfigLoader } from "../services/brand-config-service.js";
import type { PublicStorefrontMerchandisingLoader } from "../services/storefront-config-service.js";

type BrandConfigRouterOptions = Readonly<{
  demoMode: boolean;
  paymentMode: "demo" | "razorpay_test";
  loadBrandConfig: PublicBrandConfigLoader;
  loadMerchandisingConfig: PublicStorefrontMerchandisingLoader;
}>;

export function createBrandConfigRouter(
  options: BrandConfigRouterOptions,
): Router {
  const router = Router();

  router.get(
    "/brand-config",
    validateRequest({ query: noQueryParametersSchema }),
    createGetBrandConfig(
      options.loadBrandConfig,
      options.loadMerchandisingConfig,
      options.demoMode,
      options.paymentMode,
    ),
  );

  return router;
}
