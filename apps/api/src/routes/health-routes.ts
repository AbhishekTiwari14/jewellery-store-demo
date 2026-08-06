import { noQueryParametersSchema } from "@jewellery/contracts";
import { Router, type RequestHandler } from "express";

import { getHealth, getReadiness } from "../controllers/health-controller.js";
import { validateRequest } from "../middleware/validate-request.js";

export const healthRequestHandlers = [
  validateRequest({ query: noQueryParametersSchema }),
  getHealth,
] as const satisfies readonly RequestHandler[];

export const readinessRequestHandlers = [
  validateRequest({ query: noQueryParametersSchema }),
  getReadiness,
] as const satisfies readonly RequestHandler[];

export const healthRouter = Router();

healthRouter.get("/health", ...healthRequestHandlers);
healthRouter.get("/ready", ...readinessRequestHandlers);
