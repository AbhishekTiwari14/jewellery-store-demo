import {
  clientAnalyticsEventInputSchema,
  noQueryParametersSchema,
} from "@jewellery/contracts";
import { Router } from "express";

import { createRecordClientAnalyticsEvent } from "../controllers/analytics-controller.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { AnalyticsServicePort } from "../services/analytics-service.js";

export function createAnalyticsRouter(service: AnalyticsServicePort): Router {
  const router = Router();
  router.post(
    "/analytics/events",
    validateRequest({
      body: clientAnalyticsEventInputSchema,
      query: noQueryParametersSchema,
    }),
    createRecordClientAnalyticsEvent(service),
  );
  return router;
}
