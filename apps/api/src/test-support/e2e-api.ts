import type { Server } from "node:http";

import { MongoMemoryReplSet } from "mongodb-memory-server-core";

const E2E_API_PORT = 4010;
const environmentKeys = [
  "CORS_ALLOWED_ORIGINS",
  "DEMO_MODE",
  "LOG_LEVEL",
  "MONGODB_URI",
  "NODE_ENV",
  "PORT",
] as const;

export type E2eApi = Readonly<{
  stop: () => Promise<void>;
}>;

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error === undefined) resolve();
      else reject(error);
    });
  });
}

export async function startE2eApi(): Promise<E2eApi> {
  const previousEnvironment = new Map(
    environmentKeys.map((key) => [key, process.env[key]] as const),
  );
  const mongoServer = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  let server: Server | undefined;

  try {
    process.env.CORS_ALLOWED_ORIGINS = "http://127.0.0.1:3010";
    process.env.DEMO_MODE = "true";
    process.env.LOG_LEVEL = "silent";
    process.env.MONGODB_URI = mongoServer.getUri("jewellery-commerce-e2e");
    process.env.NODE_ENV = "test";
    process.env.PORT = String(E2E_API_PORT);

    const [
      { app },
      { connectToDatabase, disconnectFromDatabase },
      { seedDemoData },
    ] = await Promise.all([
      import("../app.js"),
      import("../db/connection.js"),
      import("../seeds/demo-seed-service.js"),
    ]);

    await connectToDatabase();
    await seedDemoData({ demoMode: true, reset: true });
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

      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    }
  }
}
