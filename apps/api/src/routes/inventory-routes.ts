import {
  noQueryParametersSchema,
  releaseExpiredReservationsBodySchema,
} from "@jewellery/contracts";
import { Router } from "express";

import { createReleaseExpiredReservations } from "../controllers/inventory-controller.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { InventoryServicePort } from "../services/inventory-service.js";

export function createInventoryRouter(service: InventoryServicePort): Router {
  const router = Router();

  router.post(
    "/inventory/reservations/release-expired",
    validateRequest({
      body: releaseExpiredReservationsBodySchema,
      query: noQueryParametersSchema,
    }),
    createReleaseExpiredReservations(service),
  );

  return router;
}
