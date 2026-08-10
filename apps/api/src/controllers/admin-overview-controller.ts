import type { AdminOverview, ApiSuccess } from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import type { AdminOverviewServicePort } from "../services/admin-overview-service.js";

export function createGetAdminOverview(
  service: AdminOverviewServicePort,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    if (request.adminPrincipal === undefined) {
      throw new Error("Authenticated admin principal is unavailable.");
    }
    const body: ApiSuccess<AdminOverview> = {
      data: await service.getOverview(request.adminPrincipal),
      success: true,
    };
    response.status(200).json(body);
  });
}
