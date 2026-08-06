import { fileURLToPath } from "node:url";

import { config as loadDotEnv } from "dotenv";
import { z } from "zod";

loadDotEnv({
  path: fileURLToPath(new URL("../../../../.env", import.meta.url)),
  quiet: true,
});

const nodeEnvironmentSchema = z.enum(["development", "test", "production"]);
const logLevelSchema = z.enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"]);
const booleanEnvironmentSchema = z
  .enum(["true", "false"])
  .transform((value) => value === "true");
const httpOriginSchema = z
  .string()
  .trim()
  .url()
  .regex(/^https?:\/\//i, "CORS origins must use HTTP or HTTPS.")
  .transform((value) => new URL(value).origin);
const corsOriginsSchema = z
  .string()
  .min(1)
  .default("http://localhost:3000,http://localhost:3001")
  .transform((value) => value.split(",").map((origin) => origin.trim()))
  .pipe(z.array(httpOriginSchema).min(1));

const rawEnvironmentSchema = z.object({
  CORS_ALLOWED_ORIGINS: corsOriginsSchema,
  DEMO_MODE: booleanEnvironmentSchema.default(false),
  LOG_LEVEL: logLevelSchema.default("info"),
  NODE_ENV: nodeEnvironmentSchema.default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
});

export type ApiEnvironment = Readonly<{
  corsAllowedOrigins: readonly string[];
  demoMode: boolean;
  logLevel: z.infer<typeof logLevelSchema>;
  nodeEnvironment: z.infer<typeof nodeEnvironmentSchema>;
  port: number;
  rateLimitMax: number;
  rateLimitWindowMs: number;
}>;

export function parseEnvironment(input: NodeJS.ProcessEnv): ApiEnvironment {
  const result = rawEnvironmentSchema.safeParse(input);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".") || "environment"}: ${issue.message}`)
      .join("; ");

    throw new Error(`Invalid API environment: ${issues}`);
  }

  return {
    corsAllowedOrigins: result.data.CORS_ALLOWED_ORIGINS,
    demoMode: result.data.DEMO_MODE,
    logLevel: result.data.LOG_LEVEL,
    nodeEnvironment: result.data.NODE_ENV,
    port: result.data.PORT,
    rateLimitMax: result.data.RATE_LIMIT_MAX,
    rateLimitWindowMs: result.data.RATE_LIMIT_WINDOW_MS,
  };
}

export const environment = parseEnvironment(process.env);
