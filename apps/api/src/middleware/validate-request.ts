import { ERROR_CODES } from "@jewellery/contracts";
import type { RequestHandler } from "express";
import type { Request } from "express";
import type { z } from "zod";

import { AppError } from "../errors/app-error.js";

type RequestInputLocation = "body" | "params" | "query";
type RequestValidationSchemas = Readonly<
  Partial<Record<RequestInputLocation, z.ZodType>>
>;

const requestInputLocations = ["body", "params", "query"] as const;

export function validateRequest(schemas: RequestValidationSchemas): RequestHandler {
  return (request, _response, next) => {
    const validatedInput: Partial<Record<RequestInputLocation, unknown>> = {
      ...request.validatedInput,
    };

    for (const location of requestInputLocations) {
      const schema = schemas[location];

      if (schema === undefined) {
        continue;
      }

      const result = schema.safeParse(request[location]);

      if (!result.success) {
        next(
          new AppError({
            code: ERROR_CODES.VALIDATION_ERROR,
            details: {
              issues: result.error.issues.map((issue) => ({
                code: issue.code,
                message: issue.message,
                path: issue.path.map(String),
              })),
              location,
            },
            message: "Request validation failed.",
            statusCode: 400,
          }),
        );
        return;
      }

      validatedInput[location] = result.data;
    }

    request.validatedInput = validatedInput;
    next();
  };
}

export function getValidatedRequestInput<T>(
  request: Request,
  location: RequestInputLocation,
): T {
  const input = request.validatedInput?.[location];

  if (input === undefined) {
    throw new Error(
      `Validated ${location} input is unavailable. Ensure validation middleware runs first.`,
    );
  }

  return input as T;
}
