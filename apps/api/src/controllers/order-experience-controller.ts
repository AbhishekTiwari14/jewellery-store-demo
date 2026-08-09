import type {
  ApiSuccess,
  OrderConfirmationBody,
  PublicOrderExperience,
  PublicOrderTrackingBody,
} from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { OrderExperienceServicePort } from "../services/order-experience-service.js";

export function createOrderConfirmation(
  service: OrderExperienceServicePort,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const input = getValidatedRequestInput<OrderConfirmationBody>(request, "body");
    const body: ApiSuccess<PublicOrderExperience> = {
      data: await service.confirm(input),
      success: true,
    };
    response.status(200).json(body);
  });
}

export function createPublicOrderTracking(
  service: OrderExperienceServicePort,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const input = getValidatedRequestInput<PublicOrderTrackingBody>(request, "body");
    const body: ApiSuccess<PublicOrderExperience> = {
      data: await service.track(input),
      success: true,
    };
    response.status(200).json(body);
  });
}
