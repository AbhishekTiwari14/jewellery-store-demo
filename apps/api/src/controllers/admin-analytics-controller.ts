import type { AdminAnalyticsBackfillBody, AdminAnalyticsQuery, ApiSuccess } from "@jewellery/contracts";
import type { Request, RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { AdminAnalyticsServicePort } from "../services/admin-analytics-service.js";

function principal(request: Request) {
  if (request.adminPrincipal === undefined) throw new Error("Authenticated admin principal is unavailable.");
  return request.adminPrincipal;
}

export function createGetAdminAnalytics(service: AdminAnalyticsServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const data = await service.getDashboard(principal(request), getValidatedRequestInput<AdminAnalyticsQuery>(request, "query"));
    const body: ApiSuccess<typeof data> = { data, success: true };
    response.status(200).json(body);
  });
}

export function createBackfillAdminAnalytics(service: AdminAnalyticsServicePort): RequestHandler {
  return asyncHandler(async (request, response) => {
    const data = await service.backfill(principal(request), getValidatedRequestInput<AdminAnalyticsBackfillBody>(request, "body"));
    const body: ApiSuccess<typeof data> = { data, success: true };
    response.status(200).json(body);
  });
}
