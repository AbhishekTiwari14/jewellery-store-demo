import { noQueryParametersSchema } from "@jewellery/contracts";
import { Router } from "express";

import { createGetAdminOverview } from "../controllers/admin-overview-controller.js";
import {
  createRequireAdminSession,
  createRequirePermission,
} from "../middleware/admin-auth.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { AdminOverviewServicePort } from "../services/admin-overview-service.js";

export function createAdminOverviewRouter(
  authService: AdminAuthServicePort,
  overviewService: AdminOverviewServicePort,
): Router {
  const router = Router();
  router.use("/admin/overview", (_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  router.get(
    "/admin/overview",
    validateRequest({ query: noQueryParametersSchema }),
    createRequireAdminSession(authService),
    createRequirePermission("admin.dashboard.view", authService),
    createGetAdminOverview(overviewService),
  );
  return router;
}
