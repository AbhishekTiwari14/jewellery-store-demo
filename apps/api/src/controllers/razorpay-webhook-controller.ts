import { ERROR_CODES } from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { AppError } from "../errors/app-error.js";

export const razorpayWebhookPlaceholder: RequestHandler = (
  _request,
  _response,
  next,
) => {
  next(
    new AppError({
      code: ERROR_CODES.NOT_IMPLEMENTED,
      message: "Razorpay webhook processing is reserved for Step 25.",
      statusCode: 501,
    }),
  );
};
