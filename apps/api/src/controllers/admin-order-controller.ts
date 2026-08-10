import type {
  AdminOrderDemoActionBody, AdminOrderEntityParams, AdminOrderExportQuery,
  AdminOrderFulfilmentBody, AdminOrderListQuery, AdminOrderNoteBody,
  AdminOrderStatusBody, ApiSuccess,
} from "@jewellery/contracts";
import type { Request, RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { AdminOrderServicePort } from "../services/admin-order-service.js";

function principal(request: Request) {
  if (request.adminPrincipal === undefined) throw new Error("Authenticated admin principal is unavailable.");
  return request.adminPrincipal;
}
function success<T>(data: T): ApiSuccess<T> { return { data, success: true }; }
function orderId(request: Request): string {
  return getValidatedRequestInput<AdminOrderEntityParams>(request, "params").orderId;
}

export function createListAdminOrders(service: AdminOrderServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    response.status(200).json(success(await service.listOrders(principal(request), getValidatedRequestInput<AdminOrderListQuery>(request, "query"))));
  });
}
export function createGetAdminOrder(service: AdminOrderServicePort): RequestHandler {
  return asyncHandler(async (request, response) => { response.status(200).json(success(await service.getOrder(principal(request), orderId(request)))); });
}
export function createAddAdminOrderNote(service: AdminOrderServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    response.status(200).json(success(await service.addNote(principal(request), orderId(request), getValidatedRequestInput<AdminOrderNoteBody>(request, "body"))));
  });
}
export function createTransitionAdminOrder(service: AdminOrderServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    response.status(200).json(success(await service.transitionOrder(principal(request), orderId(request), getValidatedRequestInput<AdminOrderStatusBody>(request, "body"))));
  });
}
export function createTransitionAdminOrderFulfilment(service: AdminOrderServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    response.status(200).json(success(await service.transitionFulfilment(principal(request), orderId(request), getValidatedRequestInput<AdminOrderFulfilmentBody>(request, "body"))));
  });
}
export function createCancelAdminOrder(service: AdminOrderServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    response.status(200).json(success(await service.cancel(principal(request), orderId(request), getValidatedRequestInput<AdminOrderDemoActionBody>(request, "body"))));
  });
}
export function createRefundAdminOrder(service: AdminOrderServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    response.status(200).json(success(await service.refund(principal(request), orderId(request), getValidatedRequestInput<AdminOrderDemoActionBody>(request, "body"))));
  });
}
export function createExportAdminOrders(service: AdminOrderServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const result = await service.exportCsv(principal(request), getValidatedRequestInput<AdminOrderExportQuery>(request, "query"));
    response.status(200).type("text/csv").setHeader("Content-Disposition", `attachment; filename="${result.filename}"`).send(result.content);
  });
}
