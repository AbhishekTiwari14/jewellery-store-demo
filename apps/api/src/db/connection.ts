import mongoose, { type Mongoose } from "mongoose";

import { environment } from "../config/env.js";

type ConnectionCache = {
  connection: Mongoose | undefined;
  promise: Promise<Mongoose> | undefined;
  uri: string | undefined;
};

const globalWithMongo = globalThis as typeof globalThis & {
  jewelleryMongoCache?: ConnectionCache;
};

const connectionCache =
  globalWithMongo.jewelleryMongoCache ??
  (globalWithMongo.jewelleryMongoCache = {
    connection: undefined,
    promise: undefined,
    uri: undefined,
  });

mongoose.set("sanitizeFilter", true);
mongoose.set("strictQuery", true);

export async function connectToDatabase(
  uri: string = environment.mongodbUri,
): Promise<Mongoose> {
  if (
    connectionCache.connection !== undefined &&
    connectionCache.connection.connection.readyState === 1 &&
    connectionCache.uri === uri
  ) {
    return connectionCache.connection;
  }

  if (
    connectionCache.promise === undefined ||
    connectionCache.uri !== uri ||
    mongoose.connection.readyState === 0
  ) {
    connectionCache.uri = uri;
    connectionCache.promise = mongoose.connect(uri, {
      autoIndex: environment.nodeEnvironment !== "production",
      bufferCommands: false,
      maxIdleTimeMS: 60_000,
      maxPoolSize: 5,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 10_000,
    });
  }

  try {
    connectionCache.connection = await connectionCache.promise;
    return connectionCache.connection;
  } catch (error: unknown) {
    connectionCache.connection = undefined;
    connectionCache.promise = undefined;
    connectionCache.uri = undefined;
    throw error;
  }
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function disconnectFromDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  connectionCache.connection = undefined;
  connectionCache.promise = undefined;
  connectionCache.uri = undefined;
}
