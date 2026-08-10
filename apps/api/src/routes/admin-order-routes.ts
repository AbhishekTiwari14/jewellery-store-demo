import {
  adminOrderDemoActionBodySchema, adminOrderEntityParamsSchema, adminOrderExportQuerySchema,
  adminOrderFulfilmentBodySchema, adminOrderListQuerySchema, adminOrderNoteBodySchema,
  adminOrderStatusBodySchema, noQueryParametersSchema,
} from "@jewellery/contracts";
import { Router } from "express";

import {
  createAddAdminOrderNote, createCancelAdminOrder, createExportAdminOrders, createGetAdminOrder,
  createListAdminOrders, createRefundAdminOrder, createTransitionAdminOrder, createTransitionAdminOrderFulfilment,
} from "../controllers/admin-order-controller.js";
import { createRequireAdminSession, createRequirePermission } from "../middleware/admin-auth.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { AdminOrderServicePort } from "../services/admin-order-service.js";

export function createAdminOrderRouter(authService: AdminAuthServicePort, service: AdminOrderServicePort): Router {
  const router = Router();
  router.use("/admin/orders", createRequireAdminSession(authService), createRequirePermission("orders.view", authService),
    (_request, response, next) => { response.setHeader("Cache-Control", "no-store"); next(); });
  router.get("/admin/orders", validateRequest({ query: adminOrderListQuerySchema }), createListAdminOrders(service));
  router.get("/admin/orders/export.csv", validateRequest({ query: adminOrderExportQuerySchema }), createExportAdminOrders(service));
  router.get("/admin/orders/:orderId", validateRequest({ params: adminOrderEntityParamsSchema, query: noQueryParametersSchema }), createGetAdminOrder(service));
  router.post("/admin/orders/:orderId/notes", createRequirePermission("orders.fulfil", authService),
    validateRequest({ body: adminOrderNoteBodySchema, params: adminOrderEntityParamsSchema, query: noQueryParametersSchema }), createAddAdminOrderNote(service));
  router.post("/admin/orders/:orderId/status", createRequirePermission("orders.fulfil", authService),
    validateRequest({ body: adminOrderStatusBodySchema, params: adminOrderEntityParamsSchema, query: noQueryParametersSchema }), createTransitionAdminOrder(service));
  router.post("/admin/orders/:orderId/fulfilment", createRequirePermission("orders.fulfil", authService),
    validateRequest({ body: adminOrderFulfilmentBodySchema, params: adminOrderEntityParamsSchema, query: noQueryParametersSchema }), createTransitionAdminOrderFulfilment(service));
  router.post("/admin/orders/:orderId/cancel", createRequirePermission("orders.refund", authService),
    validateRequest({ body: adminOrderDemoActionBodySchema, params: adminOrderEntityParamsSchema, query: noQueryParametersSchema }), createCancelAdminOrder(service));
  router.post("/admin/orders/:orderId/refund", createRequirePermission("orders.refund", authService),
    validateRequest({ body: adminOrderDemoActionBodySchema, params: adminOrderEntityParamsSchema, query: noQueryParametersSchema }), createRefundAdminOrder(service));
  return router;
}
