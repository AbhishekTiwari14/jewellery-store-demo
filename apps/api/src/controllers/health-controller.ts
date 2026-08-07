import { ERROR_CODES, type ApiSuccess } from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { AppError } from "../errors/app-error.js";

type ServiceStatus = Readonly<{
  service: "api";
  status: "ok" | "ready";
}>;

function sendServiceStatus(
  status: ServiceStatus["status"],
): RequestHandler {
  return (_request, response) => {
    const body: ApiSuccess<ServiceStatus> = {
      success: true,
      data: {
        service: "api",
        status,
      },
    };

    response.status(200).json(body);
  };
}

export const getHealth = sendServiceStatus("ok");

export function createGetReadiness(
  databaseReadinessProbe: () => boolean,
): RequestHandler {
  const sendReady = sendServiceStatus("ready");

  return (request, response, next) => {
    if (!databaseReadinessProbe()) {
      next(
        new AppError({
          code: ERROR_CODES.SERVICE_UNAVAILABLE,
          message: "The API is not ready to serve database-backed requests.",
          statusCode: 503,
        }),
      );
      return;
    }

    sendReady(request, response, next);
  };
}
