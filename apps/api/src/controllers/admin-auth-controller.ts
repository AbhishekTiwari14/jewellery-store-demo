import type {
  AdminLoginBody,
  AdminLogoutResult,
  AdminRevokeOtherSessionsResult,
  AdminSessionView,
  ApiSuccess,
} from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { getAdminRequestContext } from "../lib/admin-request-context.js";
import {
  clearAdminSessionCookie,
  readAdminSessionToken,
  setAdminSessionCookie,
} from "../lib/admin-session-cookie.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";

export function createAdminLogin(service: AdminAuthServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const input = getValidatedRequestInput<AdminLoginBody>(request, "body");
    const result = await service.login(input, getAdminRequestContext(request));
    setAdminSessionCookie(
      response,
      result.opaqueToken,
      new Date(result.session.expiresAt),
    );
    const body: ApiSuccess<AdminSessionView> = {
      data: result.session,
      success: true,
    };
    response.status(200).json(body);
  });
}

export function createGetAdminSession(
  service: AdminAuthServicePort,
): RequestHandler {
  return (request, response) => {
    if (request.adminPrincipal === undefined) {
      throw new Error("Authenticated admin principal is unavailable.");
    }
    const body: ApiSuccess<AdminSessionView> = {
      data: service.toSessionView(request.adminPrincipal),
      success: true,
    };
    response.status(200).json(body);
  };
}

export function createAdminLogout(service: AdminAuthServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    await service.logout(
      readAdminSessionToken(request),
      getAdminRequestContext(request),
    );
    clearAdminSessionCookie(response);
    const body: ApiSuccess<AdminLogoutResult> = {
      data: { loggedOut: true },
      success: true,
    };
    response.status(200).json(body);
  });
}

export function createRotateAdminSession(
  service: AdminAuthServicePort,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const result = await service.rotate(
      readAdminSessionToken(request),
      getAdminRequestContext(request),
    );
    setAdminSessionCookie(
      response,
      result.opaqueToken,
      new Date(result.session.expiresAt),
    );
    const body: ApiSuccess<AdminSessionView> = {
      data: result.session,
      success: true,
    };
    response.status(200).json(body);
  });
}

export function createRevokeOtherAdminSessions(
  service: AdminAuthServicePort,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    if (request.adminPrincipal === undefined) {
      throw new Error("Authenticated admin principal is unavailable.");
    }
    const revokedCount = await service.revokeOtherSessions(
      request.adminPrincipal,
      getAdminRequestContext(request),
    );
    const body: ApiSuccess<AdminRevokeOtherSessionsResult> = {
      data: { revokedCount },
      success: true,
    };
    response.status(200).json(body);
  });
}
