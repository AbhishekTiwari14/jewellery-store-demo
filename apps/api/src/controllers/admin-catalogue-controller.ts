import type {
  AdminCatalogueEntityParams,
  AdminCatalogueListQuery,
  AdminCollectionInput,
  AdminLifecycleInput,
  AdminProductInput,
  ApiSuccess,
} from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { AdminCatalogueServicePort } from "../services/admin-catalogue-service.js";

function principal(request: Parameters<RequestHandler>[0]) {
  if (request.adminPrincipal === undefined) {
    throw new Error("Authenticated admin principal is unavailable.");
  }
  return request.adminPrincipal;
}

function success<T>(data: T): ApiSuccess<T> {
  return { data, success: true };
}

export function createListAdminProducts(service: AdminCatalogueServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    response.status(200).json(
      success(
        await service.listProducts(
          principal(request),
          getValidatedRequestInput<AdminCatalogueListQuery>(request, "query"),
        ),
      ),
    );
  });
}

export function createListAdminCollections(service: AdminCatalogueServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    response.status(200).json(
      success(
        await service.listCollections(
          principal(request),
          getValidatedRequestInput<AdminCatalogueListQuery>(request, "query"),
        ),
      ),
    );
  });
}

export function createGetCollectionOptions(service: AdminCatalogueServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    response.status(200).json(
      success(await service.getCollectionOptions(principal(request))),
    );
  });
}

export function createGetAdminProduct(service: AdminCatalogueServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { entityId } = getValidatedRequestInput<AdminCatalogueEntityParams>(request, "params");
    response.status(200).json(success(await service.getProduct(principal(request), entityId)));
  });
}

export function createGetAdminCollection(service: AdminCatalogueServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { entityId } = getValidatedRequestInput<AdminCatalogueEntityParams>(request, "params");
    response.status(200).json(success(await service.getCollection(principal(request), entityId)));
  });
}

export function createCreateAdminProduct(service: AdminCatalogueServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    response.status(201).json(
      success(
        await service.createProduct(
          principal(request),
          getValidatedRequestInput<AdminProductInput>(request, "body"),
        ),
      ),
    );
  });
}

export function createCreateAdminCollection(service: AdminCatalogueServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    response.status(201).json(
      success(
        await service.createCollection(
          principal(request),
          getValidatedRequestInput<AdminCollectionInput>(request, "body"),
        ),
      ),
    );
  });
}

export function createUpdateAdminProduct(service: AdminCatalogueServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { entityId } = getValidatedRequestInput<AdminCatalogueEntityParams>(request, "params");
    response.status(200).json(
      success(
        await service.updateProduct(
          principal(request),
          entityId,
          getValidatedRequestInput<AdminProductInput>(request, "body"),
        ),
      ),
    );
  });
}

export function createUpdateAdminCollection(service: AdminCatalogueServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { entityId } = getValidatedRequestInput<AdminCatalogueEntityParams>(request, "params");
    response.status(200).json(
      success(
        await service.updateCollection(
          principal(request),
          entityId,
          getValidatedRequestInput<AdminCollectionInput>(request, "body"),
        ),
      ),
    );
  });
}

export function createTransitionAdminProduct(service: AdminCatalogueServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { entityId } = getValidatedRequestInput<AdminCatalogueEntityParams>(request, "params");
    const { targetStatus } = getValidatedRequestInput<AdminLifecycleInput>(request, "body");
    response.status(200).json(
      success(await service.transitionProduct(principal(request), entityId, targetStatus)),
    );
  });
}

export function createTransitionAdminCollection(service: AdminCatalogueServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { entityId } = getValidatedRequestInput<AdminCatalogueEntityParams>(request, "params");
    const { targetStatus } = getValidatedRequestInput<AdminLifecycleInput>(request, "body");
    response.status(200).json(
      success(await service.transitionCollection(principal(request), entityId, targetStatus)),
    );
  });
}

export function createDuplicateAdminProduct(service: AdminCatalogueServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { entityId } = getValidatedRequestInput<AdminCatalogueEntityParams>(request, "params");
    response.status(201).json(
      success(await service.duplicateProduct(principal(request), entityId)),
    );
  });
}
