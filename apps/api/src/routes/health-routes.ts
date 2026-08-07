import { noQueryParametersSchema } from "@jewellery/contracts";
import { Router, type RequestHandler } from "express";

import { createGetReadiness, getHealth } from "../controllers/health-controller.js";
import { validateRequest } from "../middleware/validate-request.js";

export const healthRequestHandlers = [
  validateRequest({ query: noQueryParametersSchema }),
  getHealth,
] as const satisfies readonly RequestHandler[];

export function createHealthRouter(
  databaseReadinessProbe: () => boolean,
): Router {
  const healthRouter = Router();
  const readinessRequestHandlers = [
    validateRequest({ query: noQueryParametersSchema }),
    createGetReadiness(databaseReadinessProbe),
  ] as const satisfies readonly RequestHandler[];

  healthRouter.get("/health", ...healthRequestHandlers);
  healthRouter.get("/ready", ...readinessRequestHandlers);

  return healthRouter;
}
