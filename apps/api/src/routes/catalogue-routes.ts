import {
  noQueryParametersSchema,
  productListQuerySchema,
  slugPathParametersSchema,
} from "@jewellery/contracts";
import { Router } from "express";

import {
  createGetCollection,
  createGetProduct,
  createListCollections,
  createListProducts,
} from "../controllers/catalogue-controller.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { PublicCatalogueServicePort } from "../services/catalogue-service.js";

export function createCatalogueRouter(
  service: PublicCatalogueServicePort,
): Router {
  const router = Router();

  router.get(
    "/collections",
    validateRequest({ query: noQueryParametersSchema }),
    createListCollections(service),
  );
  router.get(
    "/collections/:slug",
    validateRequest({
      params: slugPathParametersSchema,
      query: noQueryParametersSchema,
    }),
    createGetCollection(service),
  );
  router.get(
    "/products",
    validateRequest({ query: productListQuerySchema }),
    createListProducts(service),
  );
  router.get(
    "/products/:slug",
    validateRequest({
      params: slugPathParametersSchema,
      query: noQueryParametersSchema,
    }),
    createGetProduct(service),
  );

  return router;
}
