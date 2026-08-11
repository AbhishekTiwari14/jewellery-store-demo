import type { Server } from "node:http";

import { MongoMemoryReplSet } from "mongodb-memory-server-core";

import { DEMO_TEST_OWNER_PASSWORD } from "./demo-credentials.js";

const E2E_API_PORT = 4010;
const environmentKeys = [
  "CORS_ALLOWED_ORIGINS",
  "DEMO_MODE",
  "LOG_LEVEL",
  "MIXPANEL_TOKEN",
  "MONGODB_URI",
  "NODE_ENV",
  "PORT",
] as const;

export type E2eApi = Readonly<{
  stop: () => Promise<void>;
}>;

type StartE2eApiOptions = Readonly<{
  corsAllowedOrigin?: string;
}>;

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error === undefined) resolve();
      else reject(error);
    });
  });
}

export async function startE2eApi(
  options: StartE2eApiOptions = {},
): Promise<E2eApi> {
  const previousEnvironment = new Map(
    environmentKeys.map((key) => [key, process.env[key]] as const),
  );
  const mongoServer = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  let server: Server | undefined;

  try {
    process.env.CORS_ALLOWED_ORIGINS =
      options.corsAllowedOrigin ?? "http://127.0.0.1:3010";
    process.env.DEMO_MODE = "true";
    process.env.LOG_LEVEL = "silent";
    Reflect.deleteProperty(process.env, "MIXPANEL_TOKEN");
    process.env.MONGODB_URI = mongoServer.getUri("jewellery-commerce-e2e");
    Reflect.set(process.env, "NODE_ENV", "test");
    process.env.PORT = String(E2E_API_PORT);

    const [
      { createApp },
      { environment },
      { connectToDatabase, disconnectFromDatabase },
      { seedDemoData },
    ] = await Promise.all([
      import("../app.js"),
      import("../config/env.js"),
      import("../db/connection.js"),
      import("../seeds/demo-seed-service.js"),
    ]);

    await connectToDatabase();
    await seedDemoData({ demoMode: true, ownerPassword: DEMO_TEST_OWNER_PASSWORD, reset: true });
    const e2eEnvironment = { ...environment };
    Reflect.deleteProperty(e2eEnvironment, "mixpanelToken");
    const app = createApp(e2eEnvironment, { enableTestRoutes: true });
    server = await new Promise<Server>((resolve, reject) => {
      const listeningServer = app.listen(E2E_API_PORT, () =>
        resolve(listeningServer),
      );
      listeningServer.once("error", reject);
    });
    const activeServer = server;

    let stopped = false;

    return {
      stop: async () => {
        if (stopped) return;
        stopped = true;
        await closeServer(activeServer);
        await disconnectFromDatabase();
        await mongoServer.stop();
      },
    };
  } catch (error: unknown) {
    if (server !== undefined) await closeServer(server);
    await mongoServer.stop();
    throw error;
  } finally {
    for (const key of environmentKeys) {
      const previous = previousEnvironment.get(key);

      if (previous === undefined) Reflect.deleteProperty(process.env, key);
      else Reflect.set(process.env, key, previous);
    }
  }
}
