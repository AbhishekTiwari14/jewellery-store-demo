import type { ApiSuccess } from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import type { CronServicePort } from "../services/cron-service.js";

function success<T>(data: T): ApiSuccess<T> { return { data, success: true }; }

export const createRunDailyCron = (service: CronServicePort): RequestHandler => asyncHandler(async (_request, response) => {
  response.status(200).json(success(await service.run()));
});

export const createGetAutomationStatus = (service: CronServicePort): RequestHandler => asyncHandler(async (request, response) => {
  if (request.adminPrincipal === undefined) throw new Error("Authenticated admin principal is unavailable.");
  response.status(200).json(success(await service.status(request.adminPrincipal)));
});
