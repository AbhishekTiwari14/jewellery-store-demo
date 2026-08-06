import { app } from "./app.js";
import { environment } from "./config/env.js";
import { logger } from "./lib/logger.js";

const server = app.listen(environment.port, () => {
  logger.info(
    { port: environment.port },
    `Jewellery API listening at http://localhost:${environment.port}`,
  );
});

let shutdownStarted = false;

function shutdown(signal: NodeJS.Signals): void {
  if (shutdownStarted) {
    return;
  }

  shutdownStarted = true;
  logger.info({ signal }, "API shutdown started");

  const forceShutdownTimer = setTimeout(() => {
    logger.fatal("API shutdown timed out");
    process.exit(1);
  }, 10_000);
  forceShutdownTimer.unref();

  server.close((error) => {
    clearTimeout(forceShutdownTimer);

    if (error !== undefined) {
      logger.error({ err: error }, "API shutdown failed");
      process.exitCode = 1;
      return;
    }

    logger.info("API shutdown completed");
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
