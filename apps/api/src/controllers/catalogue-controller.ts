import type {
  ApiSuccess,
  ProductListQuery,
  PublicCollectionDetail,
  PublicCollectionList,
  PublicProductDetail,
  PublicProductList,
  SlugPathParameters,
} from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { PublicCatalogueServicePort } from "../services/catalogue-service.js";

export function createListCollections(
  service: PublicCatalogueServicePort,
): RequestHandler {
  return asyncHandler(async (_request, response) => {
    const body: ApiSuccess<PublicCollectionList> = {
      data: await service.listCollections(),
      success: true,
    };

    response.status(200).json(body);
  });
}

export function createGetCollection(
  service: PublicCatalogueServicePort,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const params = getValidatedRequestInput<SlugPathParameters>(
      request,
      "params",
    );
    const body: ApiSuccess<PublicCollectionDetail> = {
      data: await service.getCollection(params.slug),
      success: true,
    };

    response.status(200).json(body);
  });
}

export function createListProducts(
  service: PublicCatalogueServicePort,
  options?: Readonly<{ allowDisabledSearch?: boolean }>,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const query = getValidatedRequestInput<ProductListQuery>(request, "query");
    const body: ApiSuccess<PublicProductList> = {
      data: await service.listProducts(query, options),
      success: true,
    };

    response.status(200).json(body);
  });
}

export function createGetProduct(
  service: PublicCatalogueServicePort,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const params = getValidatedRequestInput<SlugPathParameters>(
      request,
      "params",
    );
    const body: ApiSuccess<PublicProductDetail> = {
      data: await service.getProduct(params.slug),
      success: true,
    };

    response.status(200).json(body);
  });
}
