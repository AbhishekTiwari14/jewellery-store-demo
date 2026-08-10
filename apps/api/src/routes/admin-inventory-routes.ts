import {
  adminInventoryAdjustmentBodySchema,
  adminInventoryEntityParamsSchema,
  adminInventoryExportQuerySchema,
  adminInventoryListQuerySchema,
  adminInventoryMovementListQuerySchema,
  adminInventoryThresholdBodySchema,
  noQueryParametersSchema,
} from "@jewellery/contracts";
import { Router } from "express";

import {
  createAdjustAdminInventory,
  createExportAdminInventory,
  createGetAdminInventory,
  createListAdminInventory,
  createListAdminInventoryMovements,
  createSetAdminInventoryThreshold,
} from "../controllers/admin-inventory-controller.js";
import {
  createRequireAdminSession,
  createRequirePermission,
} from "../middleware/admin-auth.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { AdminInventoryServicePort } from "../services/admin-inventory-service.js";

export function createAdminInventoryRouter(
  authService: AdminAuthServicePort,
  inventoryService: AdminInventoryServicePort,
): Router {
  const router = Router();
  router.use(
    "/admin/inventory",
    createRequireAdminSession(authService),
    createRequirePermission("inventory.view", authService),
    (_request, response, next) => {
      response.setHeader("Cache-Control", "no-store");
      next();
    },
  );
  router.get(
    "/admin/inventory",
    validateRequest({ query: adminInventoryListQuerySchema }),
    createListAdminInventory(inventoryService),
  );
  router.get(
    "/admin/inventory/export.csv",
    validateRequest({ query: adminInventoryExportQuerySchema }),
    createExportAdminInventory(inventoryService),
  );
  router.get(
    "/admin/inventory/:inventoryItemId",
    validateRequest({ params: adminInventoryEntityParamsSchema, query: noQueryParametersSchema }),
    createGetAdminInventory(inventoryService),
  );
  router.get(
    "/admin/inventory/:inventoryItemId/movements",
    validateRequest({ params: adminInventoryEntityParamsSchema, query: adminInventoryMovementListQuerySchema }),
    createListAdminInventoryMovements(inventoryService),
  );
  router.post(
    "/admin/inventory/:inventoryItemId/adjustments",
    createRequirePermission("inventory.adjust", authService),
    validateRequest({ body: adminInventoryAdjustmentBodySchema, params: adminInventoryEntityParamsSchema, query: noQueryParametersSchema }),
    createAdjustAdminInventory(inventoryService),
  );
  router.patch(
    "/admin/inventory/:inventoryItemId/threshold",
    createRequirePermission("inventory.adjust", authService),
    validateRequest({ body: adminInventoryThresholdBodySchema, params: adminInventoryEntityParamsSchema, query: noQueryParametersSchema }),
    createSetAdminInventoryThreshold(inventoryService),
  );
  return router;
}
