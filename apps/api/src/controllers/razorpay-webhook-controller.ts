import type { ApiSuccess, RazorpayWebhookResult } from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import type { RazorpayWebhookServicePort } from "../services/razorpay-webhook-service.js";

export function createRazorpayWebhook(service: RazorpayWebhookServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    if (!Buffer.isBuffer(request.body)) throw new Error("Razorpay raw body parser did not provide a Buffer.");
    const result = await service.process(request.body, {
      eventId: request.header("x-razorpay-event-id") ?? "",
      signature: request.header("x-razorpay-signature") ?? "",
    });
    const body: ApiSuccess<RazorpayWebhookResult> = { data: result, success: true };
    response.status(200).json(body);
  });
}
