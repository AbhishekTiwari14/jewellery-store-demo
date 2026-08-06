import { ERROR_CODES } from "@jewellery/contracts";
import cors, { type CorsOptions } from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import type { Logger } from "pino";

import { environment, type ApiEnvironment } from "./config/env.js";
import { razorpayWebhookPlaceholder } from "./controllers/razorpay-webhook-controller.js";
import { AppError } from "./errors/app-error.js";
import { createLogger, logger } from "./lib/logger.js";
import { errorMiddleware } from "./middleware/error-handler.js";
import { notFoundMiddleware } from "./middleware/not-found.js";
import { createApiRateLimiter } from "./middleware/rate-limiter.js";
import { createRequestLogger } from "./middleware/request-logger.js";
import {
  healthRequestHandlers,
} from "./routes/health-routes.js";
import { createApiRouter } from "./routes/index.js";

type CreateAppOptions = Readonly<{
  enableTestRoutes?: boolean;
  logger?: Logger;
}>;

function createCorsOptions(config: ApiEnvironment): CorsOptions {
  const allowedOrigins = new Set(config.corsAllowedOrigins);

  return {
    credentials: true,
    origin: (origin, callback) => {
      if (origin === undefined || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      callback(
        new AppError({
          code: ERROR_CODES.FORBIDDEN,
          message: "Request origin is not allowed.",
          statusCode: 403,
        }),
      );
    },
  };
}

export function createApp(
  config: ApiEnvironment = environment,
  options: CreateAppOptions = {},
): Express {
  const app = express();
  const appLogger = options.logger ?? createLogger(config);
  const apiRateLimiter = createApiRateLimiter(config);

  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(createRequestLogger(appLogger));
  app.use(helmet());
  app.use(cors(createCorsOptions(config)));

  app.post(
    "/api/v1/webhooks/razorpay",
    express.raw({ limit: "256kb", type: "application/json" }),
    razorpayWebhookPlaceholder,
  );

  app.use(express.json({ limit: "1mb" }));

  app.get("/health", apiRateLimiter, ...healthRequestHandlers);
  app.use(
    "/api/v1",
    apiRateLimiter,
    createApiRouter(
      options.enableTestRoutes === true ? { enableTestRoutes: true } : {},
    ),
  );

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}

export const app = createApp(environment, { logger });
