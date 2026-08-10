import { ERROR_CODES, type AdminPermission } from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { AppError } from "../errors/app-error.js";
import { getAdminRequestContext } from "../lib/admin-request-context.js";
import { readAdminSessionToken } from "../lib/admin-session-cookie.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import { principalHasPermission } from "../services/admin-auth-service.js";
import { asyncHandler } from "./async-handler.js";

export function createRequireAdminSession(
  service: AdminAuthServicePort,
): RequestHandler {
  return asyncHandler(async (request, _response, next) => {
    request.adminPrincipal = await service.authenticate(
      readAdminSessionToken(request),
      getAdminRequestContext(request),
    );
    next();
  });
}

export function createRequirePermission(
  permission: AdminPermission,
  service: AdminAuthServicePort,
): RequestHandler {
  return asyncHandler(async (request, _response, next) => {
    const principal = request.adminPrincipal;

    if (principal === undefined) {
      throw new Error(
        "Admin principal is unavailable. Ensure authentication middleware runs first.",
      );
    }

    if (!principalHasPermission(principal, permission)) {
      await service.auditForbidden(
        principal,
        permission,
        getAdminRequestContext(request),
      );
      throw new AppError({
        code: ERROR_CODES.FORBIDDEN,
        message: "Your admin role does not permit this action.",
        statusCode: 403,
      });
    }

    next();
  });
}
