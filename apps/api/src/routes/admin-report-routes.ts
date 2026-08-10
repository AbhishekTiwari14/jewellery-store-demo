import { adminReportDeliveryBodySchema, adminReportGenerateBodySchema, adminReportListQuerySchema, adminReportParamsSchema, emptyRequestBodySchema, noQueryParametersSchema } from "@jewellery/contracts";
import { Router } from "express";

import { createDeliverAdminReport, createDownloadAdminReport, createGenerateAdminReport, createGetAdminReport, createListAdminReportDeliveries, createListAdminReports, createRegenerateAdminReport } from "../controllers/admin-report-controller.js";
import { createRequireAdminSession, createRequirePermission } from "../middleware/admin-auth.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { AdminReportServicePort } from "../services/admin-report-service.js";
import type { ReportDeliveryServicePort } from "../services/report-delivery-service.js";

export function createAdminReportRouter(auth: AdminAuthServicePort, service: AdminReportServicePort, delivery: ReportDeliveryServicePort): Router {
  const router = Router();
  const session = createRequireAdminSession(auth);
  const view = createRequirePermission("reports.view", auth);
  const generate = createRequirePermission("reports.generate", auth);
  router.use("/admin/reports", (_request, response, next) => { response.setHeader("Cache-Control", "no-store"); next(); });
  router.get("/admin/reports", validateRequest({ query: adminReportListQuerySchema }), session, view, createListAdminReports(service));
  router.post("/admin/reports/generate", validateRequest({ body: adminReportGenerateBodySchema, query: noQueryParametersSchema }), session, generate, createGenerateAdminReport(service));
  router.get("/admin/reports/:reportId/download", validateRequest({ params: adminReportParamsSchema, query: noQueryParametersSchema }), session, view, createDownloadAdminReport(delivery));
  router.get("/admin/reports/:reportId/deliveries", validateRequest({ params: adminReportParamsSchema, query: noQueryParametersSchema }), session, view, createListAdminReportDeliveries(delivery));
  router.post("/admin/reports/:reportId/deliver", validateRequest({ body: adminReportDeliveryBodySchema, params: adminReportParamsSchema, query: noQueryParametersSchema }), session, generate, createDeliverAdminReport(delivery, "initial"));
  router.post("/admin/reports/:reportId/resend", validateRequest({ body: adminReportDeliveryBodySchema, params: adminReportParamsSchema, query: noQueryParametersSchema }), session, generate, createDeliverAdminReport(delivery, "resend"));
  router.get("/admin/reports/:reportId", validateRequest({ params: adminReportParamsSchema, query: noQueryParametersSchema }), session, view, createGetAdminReport(service));
  router.post("/admin/reports/:reportId/regenerate", validateRequest({ body: emptyRequestBodySchema, params: adminReportParamsSchema, query: noQueryParametersSchema }), session, generate, createRegenerateAdminReport(service));
  return router;
}
