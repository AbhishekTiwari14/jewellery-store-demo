import {
  guestCheckoutBodySchema,
  noQueryParametersSchema,
  razorpayCheckoutVerificationBodySchema,
} from "@jewellery/contracts";
import { Router } from "express";

import { createGuestCheckout, verifyRazorpayCheckout } from "../controllers/checkout-controller.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { CheckoutServicePort } from "../services/checkout-service.js";

export function createCheckoutRouter(service: CheckoutServicePort): Router {
  const router = Router();

  router.post(
    "/checkout",
    validateRequest({
      body: guestCheckoutBodySchema,
      query: noQueryParametersSchema,
    }),
    createGuestCheckout(service),
  );

  router.post(
    "/checkout/razorpay/verify",
    validateRequest({ body: razorpayCheckoutVerificationBodySchema, query: noQueryParametersSchema }),
    verifyRazorpayCheckout(service),
  );

  return router;
}
