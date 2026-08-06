import { Router } from "express";

import { throwIntentionalAppError } from "../controllers/test-controller.js";
import { asyncHandler } from "../middleware/async-handler.js";

export const testRouter = Router();

testRouter.get("/app-error", asyncHandler(throwIntentionalAppError));
