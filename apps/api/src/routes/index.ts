import { Router } from "express";

import { healthRouter } from "./health-routes.js";
import { testRouter } from "./test-routes.js";

type ApiRouterOptions = Readonly<{
  enableTestRoutes?: boolean;
}>;

export function createApiRouter(options: ApiRouterOptions = {}): Router {
  const router = Router();

  router.use(healthRouter);

  if (options.enableTestRoutes === true) {
    router.use("/__test__", testRouter);
  }

  return router;
}
