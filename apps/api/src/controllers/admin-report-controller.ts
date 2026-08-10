import type { AdminReportGenerateBody, AdminReportListQuery, AdminReportParams, ApiSuccess } from "@jewellery/contracts";
import type { Request, RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { AdminReportServicePort } from "../services/admin-report-service.js";

function principal(request: Request) {
  if (request.adminPrincipal === undefined) throw new Error("Authenticated admin principal is unavailable.");
  return request.adminPrincipal;
}
function success<T>(data: T): ApiSuccess<T> { return { data, success: true }; }

export const createListAdminReports = (service: AdminReportServicePort): RequestHandler => asyncHandler(async (request, response) => {
  response.status(200).json(success(await service.list(principal(request), getValidatedRequestInput<AdminReportListQuery>(request, "query"))));
});
export const createGetAdminReport = (service: AdminReportServicePort): RequestHandler => asyncHandler(async (request, response) => {
  const { reportId } = getValidatedRequestInput<AdminReportParams>(request, "params");
  response.status(200).json(success(await service.get(principal(request), reportId)));
});
export const createGenerateAdminReport = (service: AdminReportServicePort): RequestHandler => asyncHandler(async (request, response) => {
  response.status(200).json(success(await service.generate(principal(request), getValidatedRequestInput<AdminReportGenerateBody>(request, "body"))));
});
export const createRegenerateAdminReport = (service: AdminReportServicePort): RequestHandler => asyncHandler(async (request, response) => {
  const { reportId } = getValidatedRequestInput<AdminReportParams>(request, "params");
  response.status(200).json(success(await service.regenerate(principal(request), reportId)));
});
