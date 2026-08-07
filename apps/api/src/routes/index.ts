import { Router } from "express";

import { createHealthRouter } from "./health-routes.js";
import { testRouter } from "./test-routes.js";

type ApiRouterOptions = Readonly<{
  databaseReadinessProbe: () => boolean;
  enableTestRoutes?: boolean;
}>;

export function createApiRouter(options: ApiRouterOptions): Router {
  const router = Router();

  router.use(createHealthRouter(options.databaseReadinessProbe));

  if (options.enableTestRoutes === true) {
    router.use("/__test__", testRouter);
  }

  return router;
}
