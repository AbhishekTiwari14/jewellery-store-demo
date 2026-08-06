import {
  ERROR_CODES,
  type ApiFailure,
  type ErrorCode,
} from "@jewellery/contracts";
import type { ErrorRequestHandler } from "express";

import { AppError } from "../errors/app-error.js";
import { REQUEST_ID_HEADER } from "./request-logger.js";

type ErrorResponse = Readonly<{
  appError: AppError;
  originalError: unknown;
}>;

function hasNumericStatus(error: unknown): error is Error & { status: number } {
  return (
    error instanceof Error &&
    "status" in error &&
    typeof error.status === "number"
  );
}

function normalizeError(error: unknown): ErrorResponse {
  if (error instanceof AppError) {
    return { appError: error, originalError: error };
  }

  if (error instanceof SyntaxError && hasNumericStatus(error) && error.status === 400) {
    return {
      appError: new AppError({
        code: ERROR_CODES.BAD_REQUEST,
        message: "Request body contains malformed JSON.",
        statusCode: 400,
      }),
      originalError: error,
    };
  }

  if (hasNumericStatus(error) && error.status === 413) {
    return {
      appError: new AppError({
        code: ERROR_CODES.PAYLOAD_TOO_LARGE,
        message: "Request body exceeds the allowed size.",
        statusCode: 413,
      }),
      originalError: error,
    };
  }

  return {
    appError: new AppError({
      code: ERROR_CODES.INTERNAL_ERROR,
      message: "An unexpected error occurred.",
      statusCode: 500,
    }),
    originalError: error,
  };
}

function createFailure(code: ErrorCode, message: string, details?: unknown): ApiFailure {
  return {
    success: false,
    error: {
      code,
      message,
      ...(details === undefined ? {} : { details }),
    },
  };
}

export const errorMiddleware: ErrorRequestHandler = (
  error,
  request,
  response,
  _next,
) => {
  const { appError, originalError } = normalizeError(error);
  const requestId = response.getHeader(REQUEST_ID_HEADER);
  const logContext = {
    err: originalError,
    errorCode: appError.code,
    method: request.method,
    path: request.path,
    requestId,
    statusCode: appError.statusCode,
  };

  if (appError.statusCode >= 500) {
    request.log.error(logContext, "Request failed");
  } else {
    request.log.warn(logContext, "Request rejected");
  }

  response
    .status(appError.statusCode)
    .json(createFailure(appError.code, appError.message, appError.details));
};
