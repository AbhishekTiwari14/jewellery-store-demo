import type {
  AdminInventoryAdjustmentBody,
  AdminInventoryEntityParams,
  AdminInventoryExportQuery,
  AdminInventoryListQuery,
  AdminInventoryMovementListQuery,
  AdminInventoryThresholdBody,
  ApiSuccess,
} from "@jewellery/contracts";
import type { Request, RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { AdminInventoryServicePort } from "../services/admin-inventory-service.js";

function principal(request: Request) {
  if (request.adminPrincipal === undefined) {
    throw new Error("Authenticated admin principal is unavailable.");
  }
  return request.adminPrincipal;
}

function success<T>(data: T): ApiSuccess<T> {
  return { data, success: true };
}

export function createListAdminInventory(service: AdminInventoryServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    response.status(200).json(success(await service.listItems(
      principal(request),
      getValidatedRequestInput<AdminInventoryListQuery>(request, "query"),
    )));
  });
}

export function createGetAdminInventory(service: AdminInventoryServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { inventoryItemId } = getValidatedRequestInput<AdminInventoryEntityParams>(request, "params");
    response.status(200).json(success(await service.getItem(principal(request), inventoryItemId)));
  });
}

export function createListAdminInventoryMovements(service: AdminInventoryServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { inventoryItemId } = getValidatedRequestInput<AdminInventoryEntityParams>(request, "params");
    response.status(200).json(success(await service.listMovements(
      principal(request),
      inventoryItemId,
      getValidatedRequestInput<AdminInventoryMovementListQuery>(request, "query"),
    )));
  });
}

export function createAdjustAdminInventory(service: AdminInventoryServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { inventoryItemId } = getValidatedRequestInput<AdminInventoryEntityParams>(request, "params");
    response.status(200).json(success(await service.adjustStock(
      principal(request),
      inventoryItemId,
      getValidatedRequestInput<AdminInventoryAdjustmentBody>(request, "body"),
    )));
  });
}

export function createSetAdminInventoryThreshold(service: AdminInventoryServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { inventoryItemId } = getValidatedRequestInput<AdminInventoryEntityParams>(request, "params");
    response.status(200).json(success(await service.setLowStockThreshold(
      principal(request),
      inventoryItemId,
      getValidatedRequestInput<AdminInventoryThresholdBody>(request, "body"),
    )));
  });
}

export function createExportAdminInventory(service: AdminInventoryServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const result = await service.exportCsv(
      principal(request),
      getValidatedRequestInput<AdminInventoryExportQuery>(request, "query"),
    );
    response
      .status(200)
      .type("text/csv")
      .setHeader("Content-Disposition", `attachment; filename="${result.filename}"`)
      .send(result.content);
  });
}
