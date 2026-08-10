import type { PrivateBrandSettingsInput, StorefrontContent } from "@jewellery/config";
import type { AdminDiscountEntityParams, AdminDiscountInput, AdminDiscountListQuery, ApiSuccess } from "@jewellery/contracts";
import type { Request, RequestHandler } from "express";
import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { AdminBusinessServicePort } from "../services/admin-business-service.js";
function principal(request: Request) { if (request.adminPrincipal === undefined) throw new Error("Authenticated admin principal is unavailable."); return request.adminPrincipal; }
const success = <T>(data: T): ApiSuccess<T> => ({ data, success: true });
const discountId = (request: Request) => getValidatedRequestInput<AdminDiscountEntityParams>(request, "params").discountId;
export const createListAdminDiscounts = (service: AdminBusinessServicePort): RequestHandler => asyncHandler(async (request, response) => { response.status(200).json(success(await service.listDiscounts(principal(request), getValidatedRequestInput<AdminDiscountListQuery>(request, "query")))); });
export const createGetAdminDiscount = (service: AdminBusinessServicePort): RequestHandler => asyncHandler(async (request, response) => { response.status(200).json(success(await service.getDiscount(principal(request), discountId(request)))); });
export const createCreateAdminDiscount = (service: AdminBusinessServicePort): RequestHandler => asyncHandler(async (request, response) => { response.status(201).json(success(await service.createDiscount(principal(request), getValidatedRequestInput<AdminDiscountInput>(request, "body")))); });
export const createUpdateAdminDiscount = (service: AdminBusinessServicePort): RequestHandler => asyncHandler(async (request, response) => { response.status(200).json(success(await service.updateDiscount(principal(request), discountId(request), getValidatedRequestInput<AdminDiscountInput>(request, "body")))); });
export const createArchiveAdminDiscount = (service: AdminBusinessServicePort): RequestHandler => asyncHandler(async (request, response) => { response.status(200).json(success(await service.archiveDiscount(principal(request), discountId(request)))); });
export const createGetAdminContent = (service: AdminBusinessServicePort): RequestHandler => asyncHandler(async (request, response) => { response.status(200).json(success(await service.getContent(principal(request)))); });
export const createUpdateAdminContent = (service: AdminBusinessServicePort): RequestHandler => asyncHandler(async (request, response) => { response.status(200).json(success(await service.updateContent(principal(request), getValidatedRequestInput<StorefrontContent>(request, "body")))); });
export const createGetAdminSettings = (service: AdminBusinessServicePort): RequestHandler => asyncHandler(async (request, response) => { response.status(200).json(success(await service.getSettings(principal(request)))); });
export const createUpdateAdminSettings = (service: AdminBusinessServicePort): RequestHandler => asyncHandler(async (request, response) => { response.status(200).json(success(await service.updateSettings(principal(request), getValidatedRequestInput<PrivateBrandSettingsInput>(request, "body")))); });
