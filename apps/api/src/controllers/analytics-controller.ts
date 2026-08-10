import {
  type ApiSuccess,
  type ClientAnalyticsEventInput,
  type ClientAnalyticsEventResult,
} from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { AnalyticsServicePort } from "../services/analytics-service.js";

export function createRecordClientAnalyticsEvent(
  service: AnalyticsServicePort,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const data = await service.recordClientEvent(
      getValidatedRequestInput<ClientAnalyticsEventInput>(request, "body"),
    );
    const body: ApiSuccess<ClientAnalyticsEventResult> = {
      data,
      success: true,
    };
    response.status(202).json(body);
  });
}
