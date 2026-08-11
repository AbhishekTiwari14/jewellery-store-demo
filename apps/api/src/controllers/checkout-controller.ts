import type {
  ApiSuccess,
  GuestCheckoutBody,
  GuestCheckoutResult,
  RazorpayCheckoutVerificationBody,
} from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { readAnonymousCartId } from "../lib/anonymous-cart-cookie.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { CheckoutServicePort } from "../services/checkout-service.js";

export function createGuestCheckout(
  service: CheckoutServicePort,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const input = getValidatedRequestInput<GuestCheckoutBody>(request, "body");
    const result = await service.checkout(readAnonymousCartId(request), input);
    const body: ApiSuccess<GuestCheckoutResult> = {
      data: result,
      success: true,
    };

    response.status(200).json(body);
  });
}

export function verifyRazorpayCheckout(service: CheckoutServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const input = getValidatedRequestInput<RazorpayCheckoutVerificationBody>(request, "body");
    const result = await service.verifyRazorpayCheckout(readAnonymousCartId(request), input);
    const body: ApiSuccess<GuestCheckoutResult> = { data: result, success: true };
    response.status(200).json(body);
  });
}
