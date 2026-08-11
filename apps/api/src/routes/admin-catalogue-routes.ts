import {
  adminCatalogueEntityParamsSchema,
  adminCatalogueListQuerySchema,
  adminCollectionInputSchema,
  adminLifecycleInputSchema,
  adminProductInputSchema,
  emptyRequestBodySchema,
  noQueryParametersSchema,
  productCsvDryRunBodySchema,
  productCsvImportBodySchema,
} from "@jewellery/contracts";
import { Router } from "express";

import {
  createCreateAdminCollection,
  createCreateAdminProduct,
  createDuplicateAdminProduct,
  createGetAdminCollection,
  createGetAdminProduct,
  createGetCollectionOptions,
  createListAdminCollections,
  createListAdminProducts,
  createTransitionAdminCollection,
  createTransitionAdminProduct,
  createUpdateAdminCollection,
  createUpdateAdminProduct,
} from "../controllers/admin-catalogue-controller.js";
import { createDryRunProductsCsv, createExportProductsCsv, createImportProductsCsv } from "../controllers/catalogue-transfer-controller.js";
import { createRequireAdminSession, createRequirePermission } from "../middleware/admin-auth.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { AdminCatalogueServicePort } from "../services/admin-catalogue-service.js";
import type { CatalogueTransferServicePort } from "../services/catalogue-transfer-service.js";

export function createAdminCatalogueRouter(
  authService: AdminAuthServicePort,
  catalogueService: AdminCatalogueServicePort,
  transferService: CatalogueTransferServicePort,
): Router {
  const router = Router();
  router.use(
    "/admin/catalogue",
    createRequireAdminSession(authService),
    createRequirePermission("catalogue.manage", authService),
    (_request, response, next) => {
      response.setHeader("Cache-Control", "no-store");
      next();
    },
  );
  router.get(
    "/admin/catalogue/products",
    validateRequest({ query: adminCatalogueListQuerySchema }),
    createListAdminProducts(catalogueService),
  );
  router.get("/admin/catalogue/products/export.csv", validateRequest({ query: noQueryParametersSchema }), createExportProductsCsv(transferService));
  router.post("/admin/catalogue/products/import/dry-run", validateRequest({ body: productCsvDryRunBodySchema, query: noQueryParametersSchema }), createDryRunProductsCsv(transferService));
  router.post("/admin/catalogue/products/import", validateRequest({ body: productCsvImportBodySchema, query: noQueryParametersSchema }), createImportProductsCsv(transferService));
  router.post(
    "/admin/catalogue/products",
    validateRequest({ body: adminProductInputSchema, query: noQueryParametersSchema }),
    createCreateAdminProduct(catalogueService),
  );
  router.get(
    "/admin/catalogue/products/:entityId",
    validateRequest({ params: adminCatalogueEntityParamsSchema, query: noQueryParametersSchema }),
    createGetAdminProduct(catalogueService),
  );
  router.put(
    "/admin/catalogue/products/:entityId",
    validateRequest({ body: adminProductInputSchema, params: adminCatalogueEntityParamsSchema, query: noQueryParametersSchema }),
    createUpdateAdminProduct(catalogueService),
  );
  router.post(
    "/admin/catalogue/products/:entityId/lifecycle",
    validateRequest({ body: adminLifecycleInputSchema, params: adminCatalogueEntityParamsSchema, query: noQueryParametersSchema }),
    createTransitionAdminProduct(catalogueService),
  );
  router.post(
    "/admin/catalogue/products/:entityId/duplicate",
    validateRequest({ body: emptyRequestBodySchema, params: adminCatalogueEntityParamsSchema, query: noQueryParametersSchema }),
    createDuplicateAdminProduct(catalogueService),
  );
  router.get(
    "/admin/catalogue/collection-options",
    validateRequest({ query: noQueryParametersSchema }),
    createGetCollectionOptions(catalogueService),
  );
  router.get(
    "/admin/catalogue/collections",
    validateRequest({ query: adminCatalogueListQuerySchema }),
    createListAdminCollections(catalogueService),
  );
  router.post(
    "/admin/catalogue/collections",
    validateRequest({ body: adminCollectionInputSchema, query: noQueryParametersSchema }),
    createCreateAdminCollection(catalogueService),
  );
  router.get(
    "/admin/catalogue/collections/:entityId",
    validateRequest({ params: adminCatalogueEntityParamsSchema, query: noQueryParametersSchema }),
    createGetAdminCollection(catalogueService),
  );
  router.put(
    "/admin/catalogue/collections/:entityId",
    validateRequest({ body: adminCollectionInputSchema, params: adminCatalogueEntityParamsSchema, query: noQueryParametersSchema }),
    createUpdateAdminCollection(catalogueService),
  );
  router.post(
    "/admin/catalogue/collections/:entityId/lifecycle",
    validateRequest({ body: adminLifecycleInputSchema, params: adminCatalogueEntityParamsSchema, query: noQueryParametersSchema }),
    createTransitionAdminCollection(catalogueService),
  );
  return router;
}
