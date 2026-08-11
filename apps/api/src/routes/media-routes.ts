import { mediaAssetParamsSchema, mediaUploadBodySchema, mediaUploadQuerySchema, noQueryParametersSchema } from "@jewellery/contracts";
import { Router, raw } from "express";
import { createDeleteMedia, createUploadMedia } from "../controllers/media-controller.js";
import { createRequireAdminSession, createRequirePermission } from "../middleware/admin-auth.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { MediaServicePort } from "../services/media-service.js";
export function createMediaRouter(auth: AdminAuthServicePort, service: MediaServicePort): Router {
  const router = Router(); const session = createRequireAdminSession(auth); const permission = createRequirePermission("media.manage", auth);
  router.use("/admin/media", session, permission, (_request, response, next) => { response.setHeader("Cache-Control", "no-store"); next(); });
  router.post("/admin/media", validateRequest({ query: mediaUploadQuerySchema }), raw({ limit: "5mb", type: () => true }), validateRequest({ body: mediaUploadBodySchema }), createUploadMedia(service));
  router.delete("/admin/media/:mediaAssetId", validateRequest({ params: mediaAssetParamsSchema, query: noQueryParametersSchema }), createDeleteMedia(service));
  return router;
}
