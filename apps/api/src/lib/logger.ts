import pino, { type Logger } from "pino";

import { environment, type ApiEnvironment } from "../config/env.js";

export function createLogger(config: ApiEnvironment): Logger {
  return pino({
    enabled: config.nodeEnvironment !== "test",
    level: config.logLevel,
    redact: {
      censor: "[Redacted]",
      paths: ["req.headers.authorization", "req.headers.cookie"],
    },
  });
}

export const logger = createLogger(environment);
