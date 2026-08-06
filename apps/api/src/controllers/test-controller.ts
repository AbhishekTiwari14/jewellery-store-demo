import { ERROR_CODES } from "@jewellery/contracts";
import type { NextFunction, Request, Response } from "express";

import { AppError } from "../errors/app-error.js";

export async function throwIntentionalAppError(
  _request: Request,
  _response: Response,
  _next: NextFunction,
): Promise<void> {
  await Promise.resolve();

  throw new AppError({
    code: ERROR_CODES.CONFLICT,
    details: { reason: "intentional-test-error" },
    message: "Intentional AppError for middleware verification.",
    statusCode: 409,
  });
}
