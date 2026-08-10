import {
  adminLoginBodySchema,
  emptyRequestBodySchema,
  noQueryParametersSchema,
} from "@jewellery/contracts";
import { Router } from "express";

import {
  createAdminLogin,
  createAdminLogout,
  createGetAdminSession,
  createRevokeOtherAdminSessions,
  createRotateAdminSession,
} from "../controllers/admin-auth-controller.js";
import {
  createRequireAdminSession,
  createRequirePermission,
} from "../middleware/admin-auth.js";
import { createAdminLoginRateLimiter } from "../middleware/rate-limiter.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";

export function createAdminAuthRouter(service: AdminAuthServicePort): Router {
  const router = Router();
  const requireAdminSession = createRequireAdminSession(service);

  router.use("/admin/auth", (_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });

  router.post(
    "/admin/auth/login",
    createAdminLoginRateLimiter(),
    validateRequest({
      body: adminLoginBodySchema,
      query: noQueryParametersSchema,
    }),
    createAdminLogin(service),
  );
  router.get(
    "/admin/auth/session",
    validateRequest({ query: noQueryParametersSchema }),
    requireAdminSession,
    createGetAdminSession(service),
  );
  router.post(
    "/admin/auth/logout",
    validateRequest({
      body: emptyRequestBodySchema,
      query: noQueryParametersSchema,
    }),
    createAdminLogout(service),
  );
  router.post(
    "/admin/auth/rotate",
    validateRequest({
      body: emptyRequestBodySchema,
      query: noQueryParametersSchema,
    }),
    requireAdminSession,
    createRotateAdminSession(service),
  );
  router.post(
    "/admin/auth/sessions/revoke-others",
    validateRequest({
      body: emptyRequestBodySchema,
      query: noQueryParametersSchema,
    }),
    requireAdminSession,
    createRequirePermission("admin.sessions.revoke", service),
    createRevokeOtherAdminSessions(service),
  );

  return router;
}
