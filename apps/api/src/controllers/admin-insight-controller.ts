import type { AdminInsightGenerateBody, AdminInsightListQuery, AdminInsightParams, AdminInsightStateBody, ApiSuccess } from "@jewellery/contracts";
import type { Request, RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { AdminInsightServicePort } from "../services/admin-insight-service.js";

function principal(request: Request) {
  if (request.adminPrincipal === undefined) throw new Error("Authenticated admin principal is unavailable.");
  return request.adminPrincipal;
}

function success<T>(data: T): ApiSuccess<T> { return { data, success: true }; }

export const createListAdminInsights = (service: AdminInsightServicePort): RequestHandler => asyncHandler(async (request, response) => {
  response.status(200).json(success(await service.list(principal(request), getValidatedRequestInput<AdminInsightListQuery>(request, "query"))));
});

export const createGenerateAdminInsights = (service: AdminInsightServicePort): RequestHandler => asyncHandler(async (request, response) => {
  response.status(200).json(success(await service.generate(principal(request), getValidatedRequestInput<AdminInsightGenerateBody>(request, "body"))));
});

export const createSetAdminInsightStatus = (service: AdminInsightServicePort): RequestHandler => asyncHandler(async (request, response) => {
  const params = getValidatedRequestInput<AdminInsightParams>(request, "params");
  const body = getValidatedRequestInput<AdminInsightStateBody>(request, "body");
  response.status(200).json(success(await service.setStatus(principal(request), params.insightId, body.status)));
});
