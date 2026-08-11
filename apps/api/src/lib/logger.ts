import pino, { type DestinationStream, type Logger } from "pino";

import { environment, type ApiEnvironment } from "../config/env.js";

export function createLogger(config: ApiEnvironment, destination?: DestinationStream): Logger {
  return pino({
    enabled: config.nodeEnvironment !== "test",
    level: config.logLevel,
    redact: {
      censor: "[Redacted]",
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        "req.body.password",
        "req.body.razorpaySignature",
        "*.apiKey",
        "*.apiSecret",
        "*.keySecret",
        "*.password",
        "*.token",
        "*.tokenHash",
        "*.webhookSecret",
      ],
    },
  }, destination);
}

export const logger = createLogger(environment);
