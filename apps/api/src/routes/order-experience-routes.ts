import {
  noQueryParametersSchema,
  orderConfirmationBodySchema,
  publicOrderTrackingBodySchema,
} from "@jewellery/contracts";
import { Router } from "express";

import {
  createOrderConfirmation,
  createPublicOrderTracking,
} from "../controllers/order-experience-controller.js";
import { validateRequest } from "../middleware/validate-request.js";
import { createOrderAccessRateLimiter } from "../middleware/rate-limiter.js";
import type { OrderExperienceServicePort } from "../services/order-experience-service.js";

export function createOrderExperienceRouter(
  service: OrderExperienceServicePort,
): Router {
  const router = Router();
  const orderAccessRateLimiter = createOrderAccessRateLimiter();

  router.post(
    "/orders/confirmation",
    orderAccessRateLimiter,
    validateRequest({
      body: orderConfirmationBodySchema,
      query: noQueryParametersSchema,
    }),
    createOrderConfirmation(service),
  );
  router.post(
    "/orders/track",
    orderAccessRateLimiter,
    validateRequest({
      body: publicOrderTrackingBodySchema,
      query: noQueryParametersSchema,
    }),
    createPublicOrderTracking(service),
  );

  return router;
}
