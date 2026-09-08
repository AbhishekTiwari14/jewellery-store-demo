import type {
  ApiSuccess,
} from "@jewellery/contracts";
import type {
  AdminStorefrontConfig,
  StorefrontMerchandising,
} from "@jewellery/config";
import type { Request, RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { StorefrontConfigServicePort } from "../services/storefront-config-service.js";

function principal(request: Request) {
  if (request.adminPrincipal === undefined) {
    throw new Error("Authenticated admin principal is unavailable.");
  }
  return request.adminPrincipal;
}

function success<T>(data: T): ApiSuccess<T> {
  return { data, success: true };
}

export function createGetAdminStorefrontConfig(
  service: StorefrontConfigServicePort,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const data: AdminStorefrontConfig = await service.getAdminConfiguration(
      principal(request),
    );
    response.status(200).json(success(data));
  });
}

export function createUpdateAdminStorefrontConfig(
  service: StorefrontConfigServicePort,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const data = await service.updateConfiguration(
      principal(request),
      getValidatedRequestInput<StorefrontMerchandising>(request, "body"),
    );
    response.status(200).json(success(data));
  });
}
