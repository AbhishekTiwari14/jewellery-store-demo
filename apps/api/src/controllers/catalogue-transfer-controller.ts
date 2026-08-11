import type { ApiSuccess, ProductCsvDryRunBody, ProductCsvImportBody } from "@jewellery/contracts";
import type { Request, RequestHandler } from "express";
import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { CatalogueTransferServicePort } from "../services/catalogue-transfer-service.js";
function principal(request: Request) { if (request.adminPrincipal === undefined) throw new Error("Authenticated admin principal is unavailable."); return request.adminPrincipal; }
export const createExportProductsCsv = (service: CatalogueTransferServicePort): RequestHandler => asyncHandler(async (request, response) => { const result = await service.export(principal(request)); response.status(200).type("text/csv").setHeader("Content-Disposition", `attachment; filename="${result.filename}"`).send(result.content); });
export const createDryRunProductsCsv = (service: CatalogueTransferServicePort): RequestHandler => asyncHandler(async (request, response) => { const { csv } = getValidatedRequestInput<ProductCsvDryRunBody>(request, "body"); const data = await service.dryRun(principal(request), csv); response.status(200).json({ data, success: true } satisfies ApiSuccess<typeof data>); });
export const createImportProductsCsv = (service: CatalogueTransferServicePort): RequestHandler => asyncHandler(async (request, response) => { const body = getValidatedRequestInput<ProductCsvImportBody>(request, "body"); const data = await service.import(principal(request), body.csv, body.dryRunToken); response.status(200).json({ data, success: true } satisfies ApiSuccess<typeof data>); });
