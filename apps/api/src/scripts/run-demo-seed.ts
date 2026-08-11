import { environment } from "../config/env.js";
import { connectToDatabase, disconnectFromDatabase } from "../db/connection.js";
import { logger } from "../lib/logger.js";
import { DEMO_VIEWER_EMAIL, DEMO_VIEWER_PASSWORD } from "../seeds/demo-data.js";
import { seedDemoData } from "../seeds/demo-seed-service.js";

export async function runDemoSeedCommand(reset: boolean): Promise<void> {
  try {
    if (!environment.demoMode) {
      throw new Error("Demo seed commands require DEMO_MODE=true.");
    }
    if (environment.demoOwnerPassword === undefined) throw new Error("Demo seed commands require a private DEMO_OWNER_PASSWORD.");

    await connectToDatabase();
    const summary = await seedDemoData({ demoMode: environment.demoMode, ownerPassword: environment.demoOwnerPassword, reset });
    logger.info(
      {
        publicViewerCredentials: {
          email: DEMO_VIEWER_EMAIL,
          password: DEMO_VIEWER_PASSWORD,
        },
        reset,
        summary,
      },
      "Demo database seed completed",
    );
  } catch (error: unknown) {
    logger.error({ err: error, reset }, "Demo database seed failed");
    process.exitCode = 1;
  } finally {
    try {
      await disconnectFromDatabase();
    } catch (error: unknown) {
      logger.error({ err: error }, "MongoDB disconnect failed after seed command");
      process.exitCode = 1;
    }
  }
}
