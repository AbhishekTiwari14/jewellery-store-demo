import { Router } from "express";

import { emptyRequestBodySchema, noQueryParametersSchema } from "@jewellery/contracts";

import {
  expireCurrentAdminSession,
  revokeCurrentAdminSession,
  throwIntentionalAppError,
} from "../controllers/test-controller.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { validateRequest } from "../middleware/validate-request.js";

export const testRouter = Router();

testRouter.get("/app-error", asyncHandler(throwIntentionalAppError));
testRouter.post(
  "/admin/session/expire",
  validateRequest({ body: emptyRequestBodySchema, query: noQueryParametersSchema }),
  asyncHandler(expireCurrentAdminSession),
);
testRouter.post(
  "/admin/session/revoke",
  validateRequest({ body: emptyRequestBodySchema, query: noQueryParametersSchema }),
  asyncHandler(revokeCurrentAdminSession),
);
