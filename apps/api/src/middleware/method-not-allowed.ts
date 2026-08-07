import { ERROR_CODES } from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { AppError } from "../errors/app-error.js";

export function createMethodNotAllowedHandler(
  allowedMethods: readonly string[],
): RequestHandler {
  const allowHeader = allowedMethods.join(", ");

  return (request, response, next) => {
    response.set("Allow", allowHeader);
    next(
      new AppError({
        code: ERROR_CODES.METHOD_NOT_ALLOWED,
        message: `Method ${request.method} is not allowed for ${request.path}.`,
        statusCode: 405,
      }),
    );
  };
}
