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
const trustProxyHopsSchema = z
  .string()
  .regex(/^\d+$/, "TRUST_PROXY_HOPS must be a non-negative integer.")
  .transform(Number)
  .pipe(z.number().int().min(0).max(10));
const mongoUriSchema = z
  .string()
  .trim()
  .url()
  .regex(
    /^mongodb(?:\+srv)?:\/\//i,
    "MONGODB_URI must use the mongodb or mongodb+srv protocol.",
  );
const defaultMongoUri = "mongodb://127.0.0.1:27017/jewellery-commerce-demo";
const defaultCorsAllowedOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
] as const;
const httpOriginSchema = z
  .string()
  .trim()
  .url()
  .regex(/^https?:\/\//i, "CORS origins must use HTTP or HTTPS.")
  .transform((value) => new URL(value))
  .refine(
    (url) => url.username.length === 0 && url.password.length === 0,
    "CORS origins must not include credentials.",
  )
  .refine(
    (url) => url.pathname === "/" && url.search.length === 0 && url.hash.length === 0,
    "CORS origins must not include a path, query, or fragment.",
  )
  .refine(
    (url) => !url.hostname.includes("*"),
    "CORS origins must not include wildcards.",
  )
  .transform((url) => url.origin);
const corsOriginsSchema = z
  .string()
  .min(1)
  .transform((value) => value.split(",").map((origin) => origin.trim()))
  .pipe(z.array(httpOriginSchema).min(1))
  .transform((origins) => [...new Set(origins)]);

const rawEnvironmentSchema = z
  .object({
    CORS_ALLOWED_ORIGINS: corsOriginsSchema.optional(),
    DEMO_MODE: booleanEnvironmentSchema.default(false),
    LOG_LEVEL: logLevelSchema.default("info"),
    MONGODB_URI: mongoUriSchema.optional(),
    NODE_ENV: nodeEnvironmentSchema.default("development"),
    PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
    TRUST_PROXY_HOPS: trustProxyHopsSchema.optional(),
  })
  .superRefine((value, context) => {
    if (
      value.NODE_ENV === "production" &&
      value.CORS_ALLOWED_ORIGINS === undefined
    ) {
      context.addIssue({
        code: "custom",
        message: "CORS_ALLOWED_ORIGINS must be set explicitly in production.",
        path: ["CORS_ALLOWED_ORIGINS"],
      });
    }

    if (value.NODE_ENV === "production" && value.MONGODB_URI === undefined) {
      context.addIssue({
        code: "custom",
        message: "MONGODB_URI must be set explicitly in production.",
        path: ["MONGODB_URI"],
      });
    }

    if (
      value.NODE_ENV === "production" &&
      value.TRUST_PROXY_HOPS === undefined
    ) {
      context.addIssue({
        code: "custom",
        message: "TRUST_PROXY_HOPS must be set explicitly in production.",
        path: ["TRUST_PROXY_HOPS"],
      });
    }
  });

export type ApiEnvironment = Readonly<{
  corsAllowedOrigins: readonly string[];
  demoMode: boolean;
  logLevel: z.infer<typeof logLevelSchema>;
  mongodbUri: string;
  nodeEnvironment: z.infer<typeof nodeEnvironmentSchema>;
  port: number;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  trustProxyHops: number;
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
    corsAllowedOrigins:
      result.data.CORS_ALLOWED_ORIGINS ?? defaultCorsAllowedOrigins,
    demoMode: result.data.DEMO_MODE,
    logLevel: result.data.LOG_LEVEL,
    mongodbUri: result.data.MONGODB_URI ?? defaultMongoUri,
    nodeEnvironment: result.data.NODE_ENV,
    port: result.data.PORT,
    rateLimitMax: result.data.RATE_LIMIT_MAX,
    rateLimitWindowMs: result.data.RATE_LIMIT_WINDOW_MS,
    trustProxyHops: result.data.TRUST_PROXY_HOPS ?? 0,
  };
}

export const environment = parseEnvironment(process.env);
