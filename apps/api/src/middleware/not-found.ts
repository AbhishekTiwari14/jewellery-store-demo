import { ERROR_CODES } from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { AppError } from "../errors/app-error.js";

export const notFoundMiddleware: RequestHandler = (request, _response, next) => {
  next(
    new AppError({
      code: ERROR_CODES.NOT_FOUND,
      message: `Route ${request.method} ${request.path} was not found.`,
      statusCode: 404,
    }),
  );
};
