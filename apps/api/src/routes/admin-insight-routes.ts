import { adminInsightGenerateBodySchema, adminInsightListQuerySchema, adminInsightParamsSchema, adminInsightStateBodySchema, noQueryParametersSchema } from "@jewellery/contracts";
import { Router } from "express";

import { createGenerateAdminInsights, createListAdminInsights, createSetAdminInsightStatus } from "../controllers/admin-insight-controller.js";
import { createRequireAdminSession, createRequirePermission } from "../middleware/admin-auth.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { AdminInsightServicePort } from "../services/admin-insight-service.js";

export function createAdminInsightRouter(auth: AdminAuthServicePort, service: AdminInsightServicePort): Router {
  const router = Router();
  const session = createRequireAdminSession(auth);
  const permission = createRequirePermission("analytics.view", auth);
  router.use("/admin/insights", (_request, response, next) => { response.setHeader("Cache-Control", "no-store"); next(); });
  router.get("/admin/insights", validateRequest({ query: adminInsightListQuerySchema }), session, permission, createListAdminInsights(service));
  router.post("/admin/insights/generate", validateRequest({ body: adminInsightGenerateBodySchema, query: noQueryParametersSchema }), session, permission, createGenerateAdminInsights(service));
  router.patch("/admin/insights/:insightId/status", validateRequest({ body: adminInsightStateBodySchema, params: adminInsightParamsSchema, query: noQueryParametersSchema }), session, permission, createSetAdminInsightStatus(service));
  return router;
}
