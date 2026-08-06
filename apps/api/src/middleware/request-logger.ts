import { randomUUID } from "node:crypto";

import type { Request, RequestHandler, Response } from "express";
import { pinoHttp } from "pino-http";
import type { Logger } from "pino";

export const REQUEST_ID_HEADER = "x-request-id";

export function createRequestLogger(logger: Logger): RequestHandler {
  return pinoHttp<Request, Response>({
    customLogLevel: (_request, response, error) => {
      if (error !== undefined || response.statusCode >= 400) {
        return "silent";
      }

      return "info";
    },
    genReqId: (_request, response) => {
      const requestId = randomUUID();
      response.setHeader(REQUEST_ID_HEADER, requestId);
      return requestId;
    },
    logger,
  });
}
