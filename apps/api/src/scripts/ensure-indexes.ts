import { connectToDatabase, disconnectFromDatabase } from "../db/connection.js";
import { createApplicationIndexes } from "../db/indexes.js";
import { logger } from "../lib/logger.js";

try {
  await connectToDatabase();
  await createApplicationIndexes();
  logger.info("MongoDB application indexes are ready");
} catch (error: unknown) {
  logger.error({ err: error }, "MongoDB index deployment failed");
  process.exitCode = 1;
} finally {
  try {
    await disconnectFromDatabase();
  } catch (error: unknown) {
    logger.error({ err: error }, "MongoDB disconnect failed after index deployment");
    process.exitCode = 1;
  }
}
