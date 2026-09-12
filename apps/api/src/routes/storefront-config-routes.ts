import { storefrontMerchandisingSchema } from "@jewellery/config";
import { noQueryParametersSchema, productListQuerySchema } from "@jewellery/contracts";
import { Router } from "express";

import {
  createGetAdminStorefrontConfig,
  createUpdateAdminStorefrontConfig,
} from "../controllers/storefront-config-controller.js";
import { createListProducts } from "../controllers/catalogue-controller.js";
import {
  createRequireAdminSession,
  createRequirePermission,
} from "../middleware/admin-auth.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { PublicCatalogueServicePort } from "../services/catalogue-service.js";
import type { StorefrontConfigServicePort } from "../services/storefront-config-service.js";

export function createStorefrontConfigRouter(
  auth: AdminAuthServicePort,
  service: StorefrontConfigServicePort,
  catalogue: PublicCatalogueServicePort,
): Router {
  const router = Router();
  const session = createRequireAdminSession(auth);
  const permission = createRequirePermission("marketing.manage", auth);

  router.use(
    "/admin/storefront-config",
    session,
    permission,
    (_request, response, next) => {
      response.setHeader("Cache-Control", "no-store");
      next();
    },
  );
  router.get(
    "/admin/storefront-config",
    validateRequest({ query: noQueryParametersSchema }),
    createGetAdminStorefrontConfig(service),
  );
  router.get(
    "/admin/storefront-config/featured-products",
    validateRequest({ query: productListQuerySchema }),
    createListProducts(catalogue, { allowDisabledSearch: true }),
  );
  router.put(
    "/admin/storefront-config",
    validateRequest({
      body: storefrontMerchandisingSchema,
      query: noQueryParametersSchema,
    }),
    createUpdateAdminStorefrontConfig(service),
  );

  return router;
}
