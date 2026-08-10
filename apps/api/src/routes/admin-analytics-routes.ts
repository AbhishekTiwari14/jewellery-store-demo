import { adminAnalyticsBackfillBodySchema, adminAnalyticsQuerySchema, noQueryParametersSchema } from "@jewellery/contracts";
import { Router } from "express";

import { createBackfillAdminAnalytics, createGetAdminAnalytics } from "../controllers/admin-analytics-controller.js";
import { createRequireAdminSession, createRequirePermission } from "../middleware/admin-auth.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAnalyticsServicePort } from "../services/admin-analytics-service.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";

export function createAdminAnalyticsRouter(auth: AdminAuthServicePort, service: AdminAnalyticsServicePort): Router {
  const router = Router();
  router.use("/admin/analytics", (_request, response, next) => { response.setHeader("Cache-Control", "no-store"); next(); });
  router.get("/admin/analytics", validateRequest({ query: adminAnalyticsQuerySchema }), createRequireAdminSession(auth), createRequirePermission("analytics.view", auth), createGetAdminAnalytics(service));
  router.post("/admin/analytics/backfill", validateRequest({ body: adminAnalyticsBackfillBodySchema, query: noQueryParametersSchema }), createRequireAdminSession(auth), createRequirePermission("analytics.backfill", auth), createBackfillAdminAnalytics(service));
  return router;
}
