import type { ApiSuccess, MediaAssetParams, MediaUploadBody, MediaUploadQuery } from "@jewellery/contracts";
import type { Request, RequestHandler } from "express";
import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { MediaServicePort } from "../services/media-service.js";
function principal(request: Request) { if (request.adminPrincipal === undefined) throw new Error("Authenticated admin principal is unavailable."); return request.adminPrincipal; }
export const createUploadMedia = (service: MediaServicePort): RequestHandler => asyncHandler(async (request, response) => { const query = getValidatedRequestInput<MediaUploadQuery>(request, "query"); const body = getValidatedRequestInput<MediaUploadBody>(request, "body"); const data = await service.upload(principal(request), query.context, Buffer.from(body)); response.status(201).json({ data, success: true } satisfies ApiSuccess<typeof data>); });
export const createDeleteMedia = (service: MediaServicePort): RequestHandler => asyncHandler(async (request, response) => { const { mediaAssetId } = getValidatedRequestInput<MediaAssetParams>(request, "params"); const data = await service.delete(principal(request), mediaAssetId); response.status(200).json({ data, success: true } satisfies ApiSuccess<typeof data>); });
