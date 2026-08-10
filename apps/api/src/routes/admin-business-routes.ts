import { privateBrandSettingsInputSchema, storefrontContentSchema } from "@jewellery/config";
import { adminDiscountEntityParamsSchema, adminDiscountInputSchema, adminDiscountListQuerySchema, noQueryParametersSchema } from "@jewellery/contracts";
import { Router } from "express";
import { createArchiveAdminDiscount, createCreateAdminDiscount, createGetAdminContent, createGetAdminDiscount, createGetAdminSettings, createListAdminDiscounts, createUpdateAdminContent, createUpdateAdminDiscount, createUpdateAdminSettings } from "../controllers/admin-business-controller.js";
import { createRequireAdminSession, createRequirePermission } from "../middleware/admin-auth.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { AdminBusinessServicePort } from "../services/admin-business-service.js";
export function createAdminBusinessRouter(auth: AdminAuthServicePort, service: AdminBusinessServicePort) {
  const router = Router(); const session = createRequireAdminSession(auth); const marketing = createRequirePermission("marketing.manage", auth); const brand = createRequirePermission("brand.manage", auth);
  router.get("/admin/discounts", session, marketing, validateRequest({ query: adminDiscountListQuerySchema }), createListAdminDiscounts(service));
  router.post("/admin/discounts", session, marketing, validateRequest({ body: adminDiscountInputSchema, query: noQueryParametersSchema }), createCreateAdminDiscount(service));
  router.get("/admin/discounts/:discountId", session, marketing, validateRequest({ params: adminDiscountEntityParamsSchema, query: noQueryParametersSchema }), createGetAdminDiscount(service));
  router.put("/admin/discounts/:discountId", session, marketing, validateRequest({ body: adminDiscountInputSchema, params: adminDiscountEntityParamsSchema, query: noQueryParametersSchema }), createUpdateAdminDiscount(service));
  router.delete("/admin/discounts/:discountId", session, marketing, validateRequest({ params: adminDiscountEntityParamsSchema, query: noQueryParametersSchema }), createArchiveAdminDiscount(service));
  router.get("/admin/content", session, marketing, validateRequest({ query: noQueryParametersSchema }), createGetAdminContent(service));
  router.put("/admin/content", session, marketing, validateRequest({ body: storefrontContentSchema, query: noQueryParametersSchema }), createUpdateAdminContent(service));
  router.get("/admin/settings", session, brand, validateRequest({ query: noQueryParametersSchema }), createGetAdminSettings(service));
  router.put("/admin/settings", session, brand, validateRequest({ body: privateBrandSettingsInputSchema, query: noQueryParametersSchema }), createUpdateAdminSettings(service));
  return router;
}
