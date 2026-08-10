import { ERROR_CODES } from "@jewellery/contracts";
import { rateLimit, type RateLimitRequestHandler } from "express-rate-limit";

import type { ApiEnvironment } from "../config/env.js";
import { AppError } from "../errors/app-error.js";

export function createApiRateLimiter(config: ApiEnvironment): RateLimitRequestHandler {
  return rateLimit({
    handler: (_request, _response, next) => {
      next(
        new AppError({
          code: ERROR_CODES.RATE_LIMITED,
          message: "Too many requests. Please try again later.",
          statusCode: 429,
        }),
      );
    },
    legacyHeaders: false,
    limit: config.rateLimitMax,
    standardHeaders: "draft-8",
    windowMs: config.rateLimitWindowMs,
  });
}

export function createOrderAccessRateLimiter(): RateLimitRequestHandler {
  return rateLimit({
    handler: (_request, _response, next) => {
      next(
        new AppError({
          code: ERROR_CODES.RATE_LIMITED,
          message: "Too many order verification attempts. Please try again later.",
          statusCode: 429,
        }),
      );
    },
    legacyHeaders: false,
    limit: 10,
    standardHeaders: "draft-8",
    windowMs: 15 * 60 * 1_000,
  });
}

export function createAdminLoginRateLimiter(): RateLimitRequestHandler {
  return rateLimit({
    handler: (_request, _response, next) => {
      next(
        new AppError({
          code: ERROR_CODES.RATE_LIMITED,
          message: "Too many failed admin login attempts. Please try again later.",
          statusCode: 429,
        }),
      );
    },
    legacyHeaders: false,
    limit: 5,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    windowMs: 15 * 60 * 1_000,
  });
}
