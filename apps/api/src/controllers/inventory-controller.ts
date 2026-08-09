import type {
  ApiSuccess,
  ReleaseExpiredReservationsBody,
  ReleaseExpiredReservationsResult,
} from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { InventoryServicePort } from "../services/inventory-service.js";

export function createReleaseExpiredReservations(
  service: InventoryServicePort,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { limit } =
      getValidatedRequestInput<ReleaseExpiredReservationsBody>(request, "body");
    const result = await service.releaseExpiredReservations(limit);
    const body: ApiSuccess<ReleaseExpiredReservationsResult> = {
      data: result,
      success: true,
    };

    response.status(200).json(body);
  });
}
