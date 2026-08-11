import { timingSafeEqual } from "node:crypto";

import { noQueryParametersSchema } from "@jewellery/contracts";
import { Router, type RequestHandler } from "express";

import { createGetAutomationStatus, createRunDailyCron } from "../controllers/cron-controller.js";
import { createRequireAdminSession, createRequirePermission } from "../middleware/admin-auth.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { CronServicePort } from "../services/cron-service.js";

function authorized(actual: string | undefined, secret: string | undefined): boolean {
  if (actual === undefined || secret === undefined) return false;
  const expected = `Bearer ${secret}`;
  const actualBuffer = Buffer.from(actual); const expectedBuffer = Buffer.from(expected);
  return actualBuffer.byteLength === expectedBuffer.byteLength && timingSafeEqual(actualBuffer, expectedBuffer);
}

function requireCronSecret(secret: string | undefined): RequestHandler {
  return (request, response, next) => {
    if (!authorized(request.header("authorization"), secret)) { response.status(401).json({ error: { code: "UNAUTHORIZED", message: "Cron authentication failed." }, success: false }); return; }
    next();
  };
}

export function createCronRouter(secret: string | undefined, service: CronServicePort): Router {
  const router = Router();
  router.get("/cron/daily", validateRequest({ query: noQueryParametersSchema }), requireCronSecret(secret), createRunDailyCron(service));
  return router;
}

export function createAdminAutomationRouter(auth: AdminAuthServicePort, service: CronServicePort): Router {
  const router = Router();
  router.get("/admin/automation/status", validateRequest({ query: noQueryParametersSchema }), createRequireAdminSession(auth), createRequirePermission("reports.view", auth), createGetAutomationStatus(service));
  return router;
}
