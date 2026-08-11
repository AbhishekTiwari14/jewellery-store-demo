import { demoResetBodySchema, demoSimulationBodySchema, noQueryParametersSchema } from "@jewellery/contracts";
import { Router } from "express";

import { createGetDemoStatus, createResetDemoSimulation, createRunDemoSimulation } from "../controllers/demo-simulation-controller.js";
import { createRequireAdminSession, createRequirePermission } from "../middleware/admin-auth.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { DemoSimulationServicePort } from "../services/demo-simulation-service.js";

export function createDemoSimulationRouter(auth: AdminAuthServicePort, service: DemoSimulationServicePort): Router {
  const router = Router();
  const session = createRequireAdminSession(auth);
  const owner = createRequirePermission("demo.manage", auth);
  router.use("/admin/demo", (_request, response, next) => { response.setHeader("Cache-Control", "no-store"); next(); });
  router.get("/admin/demo", validateRequest({ query: noQueryParametersSchema }), session, owner, createGetDemoStatus(service));
  router.post("/admin/demo/simulate", validateRequest({ body: demoSimulationBodySchema, query: noQueryParametersSchema }), session, owner, createRunDemoSimulation(service));
  router.post("/admin/demo/reset", validateRequest({ body: demoResetBodySchema, query: noQueryParametersSchema }), session, owner, createResetDemoSimulation(service));
  return router;
}
