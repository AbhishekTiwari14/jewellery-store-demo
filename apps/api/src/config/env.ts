import { fileURLToPath } from "node:url";

import { config as loadDotEnv } from "dotenv";
import { z } from "zod";

if (process.env.NODE_ENV !== "production") {
  loadDotEnv({
    path: fileURLToPath(new URL("../../../../.env", import.meta.url)),
    quiet: true,
  });
}

const nodeEnvironmentSchema = z.enum(["development", "test", "production"]);
const logLevelSchema = z.enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"]);
const booleanEnvironmentSchema = z
  .enum(["true", "false"])
  .transform((value) => value === "true");
const paymentModeSchema = z.enum(["demo", "razorpay_test"]);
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
const defaultOrderAccessTokenSecret =
  "development-only-order-access-secret-change-before-production";
const defaultStorefrontUrl = "http://localhost:3000";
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
    CLOUDINARY_API_KEY: z.string().trim().min(1).optional(),
    CLOUDINARY_API_SECRET: z.string().trim().min(1).optional(),
    CLOUDINARY_CLOUD_NAME: z.string().trim().regex(/^[a-zA-Z0-9_-]+$/).optional(),
    CRON_SECRET: z.string().min(16).max(256).optional(),
    DEMO_MODE: booleanEnvironmentSchema.default(false),
    DEMO_OWNER_PASSWORD: z.string().min(12).max(128).optional(),
    LOG_LEVEL: logLevelSchema.default("info"),
    MIXPANEL_TOKEN: z.string().trim().min(1).max(200).optional(),
    MONGODB_URI: mongoUriSchema.optional(),
    NODE_ENV: nodeEnvironmentSchema.default("development"),
    ORDER_ACCESS_TOKEN_SECRET: z.string().min(32).optional(),
    PAYMENT_MODE: paymentModeSchema.default("demo"),
    PORT: z.coerce.number().int().min(1).max(65_535).optional(),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
    RESEND_API_KEY: z.string().trim().min(1).optional(),
    RESEND_FROM_EMAIL: z.email().max(254).optional(),
    RAZORPAY_KEY_ID: z.string().trim().min(1).max(200).optional(),
    RAZORPAY_KEY_SECRET: z.string().min(16).max(256).optional(),
    RAZORPAY_WEBHOOK_SECRET: z.string().min(16).max(256).optional(),
    STOREFRONT_URL: httpOriginSchema.optional(),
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

    if (value.NODE_ENV === "production" && value.PORT === undefined) {
      context.addIssue({
        code: "custom",
        message: "PORT must be supplied by the production container platform.",
        path: ["PORT"],
      });
    }

    if (value.NODE_ENV === "production" && value.CRON_SECRET === undefined) {
      context.addIssue({ code: "custom", message: "CRON_SECRET must be set explicitly in production.", path: ["CRON_SECRET"] });
    }
    if (value.NODE_ENV === "production" && value.DEMO_MODE && value.DEMO_OWNER_PASSWORD === undefined) context.addIssue({ code: "custom", message: "DEMO_OWNER_PASSWORD must be set explicitly for a production demo.", path: ["DEMO_OWNER_PASSWORD"] });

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

    if (
      value.NODE_ENV === "production" &&
      value.ORDER_ACCESS_TOKEN_SECRET === undefined
    ) {
      context.addIssue({
        code: "custom",
        message: "ORDER_ACCESS_TOKEN_SECRET must be set explicitly in production.",
        path: ["ORDER_ACCESS_TOKEN_SECRET"],
      });
    }

    if (value.NODE_ENV === "production" && value.STOREFRONT_URL === undefined) {
      context.addIssue({
        code: "custom",
        message: "STOREFRONT_URL must be set explicitly in production.",
        path: ["STOREFRONT_URL"],
      });
    }

    if (
      (value.RESEND_API_KEY === undefined) !==
      (value.RESEND_FROM_EMAIL === undefined)
    ) {
      context.addIssue({
        code: "custom",
        message: "RESEND_API_KEY and RESEND_FROM_EMAIL must be configured together.",
        path: [
          value.RESEND_API_KEY === undefined
            ? "RESEND_API_KEY"
            : "RESEND_FROM_EMAIL",
        ],
      });
    }
    const cloudinaryValues = [value.CLOUDINARY_CLOUD_NAME, value.CLOUDINARY_API_KEY, value.CLOUDINARY_API_SECRET];
    if (cloudinaryValues.some((entry) => entry !== undefined) && cloudinaryValues.some((entry) => entry === undefined)) context.addIssue({ code: "custom", message: "CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET must be configured together.", path: ["CLOUDINARY_CLOUD_NAME"] });
    const razorpayValues = [value.RAZORPAY_KEY_ID, value.RAZORPAY_KEY_SECRET, value.RAZORPAY_WEBHOOK_SECRET];
    if (razorpayValues.some((entry) => entry !== undefined) && razorpayValues.some((entry) => entry === undefined)) context.addIssue({ code: "custom", message: "RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET must be configured together.", path: ["RAZORPAY_KEY_ID"] });
    if (value.PAYMENT_MODE === "razorpay_test" && razorpayValues.some((entry) => entry === undefined)) context.addIssue({ code: "custom", message: "Razorpay Test Mode credentials are required when PAYMENT_MODE=razorpay_test.", path: ["PAYMENT_MODE"] });
    if (value.RAZORPAY_KEY_ID !== undefined && !/^rzp_test_[A-Za-z0-9]+$/.test(value.RAZORPAY_KEY_ID)) context.addIssue({ code: "custom", message: "Only a Razorpay Test Mode key ID beginning with rzp_test_ is allowed; live payments are disabled.", path: ["RAZORPAY_KEY_ID"] });
  });

export type ApiEnvironment = Readonly<{
  cloudinaryApiKey?: string;
  cloudinaryApiSecret?: string;
  cloudinaryCloudName?: string;
  corsAllowedOrigins: readonly string[];
  cronSecret?: string;
  demoMode: boolean;
  demoOwnerPassword?: string;
  logLevel: z.infer<typeof logLevelSchema>;
  mixpanelToken?: string;
  mongodbUri: string;
  nodeEnvironment: z.infer<typeof nodeEnvironmentSchema>;
  orderAccessTokenSecret: string;
  paymentMode: z.infer<typeof paymentModeSchema>;
  port: number;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  resendApiKey?: string;
  resendFromEmail?: string;
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  razorpayWebhookSecret?: string;
  storefrontUrl: string;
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
    ...(result.data.CLOUDINARY_API_KEY === undefined ? {} : { cloudinaryApiKey: result.data.CLOUDINARY_API_KEY }),
    ...(result.data.CLOUDINARY_API_SECRET === undefined ? {} : { cloudinaryApiSecret: result.data.CLOUDINARY_API_SECRET }),
    ...(result.data.CLOUDINARY_CLOUD_NAME === undefined ? {} : { cloudinaryCloudName: result.data.CLOUDINARY_CLOUD_NAME }),
    corsAllowedOrigins:
      result.data.CORS_ALLOWED_ORIGINS ?? defaultCorsAllowedOrigins,
    ...(result.data.CRON_SECRET === undefined ? {} : { cronSecret: result.data.CRON_SECRET }),
    demoMode: result.data.DEMO_MODE,
    ...(result.data.DEMO_OWNER_PASSWORD === undefined ? {} : { demoOwnerPassword: result.data.DEMO_OWNER_PASSWORD }),
    logLevel: result.data.LOG_LEVEL,
    ...(result.data.MIXPANEL_TOKEN === undefined
      ? {}
      : { mixpanelToken: result.data.MIXPANEL_TOKEN }),
    mongodbUri: result.data.MONGODB_URI ?? defaultMongoUri,
    nodeEnvironment: result.data.NODE_ENV,
    orderAccessTokenSecret:
      result.data.ORDER_ACCESS_TOKEN_SECRET ?? defaultOrderAccessTokenSecret,
    paymentMode: result.data.PAYMENT_MODE,
    port: result.data.PORT ?? 4000,
    rateLimitMax: result.data.RATE_LIMIT_MAX,
    rateLimitWindowMs: result.data.RATE_LIMIT_WINDOW_MS,
    ...(result.data.RESEND_API_KEY === undefined
      ? {}
      : { resendApiKey: result.data.RESEND_API_KEY }),
    ...(result.data.RESEND_FROM_EMAIL === undefined
      ? {}
      : { resendFromEmail: result.data.RESEND_FROM_EMAIL }),
    ...(result.data.RAZORPAY_KEY_ID === undefined ? {} : { razorpayKeyId: result.data.RAZORPAY_KEY_ID }),
    ...(result.data.RAZORPAY_KEY_SECRET === undefined ? {} : { razorpayKeySecret: result.data.RAZORPAY_KEY_SECRET }),
    ...(result.data.RAZORPAY_WEBHOOK_SECRET === undefined ? {} : { razorpayWebhookSecret: result.data.RAZORPAY_WEBHOOK_SECRET }),
    storefrontUrl: result.data.STOREFRONT_URL ?? defaultStorefrontUrl,
    trustProxyHops: result.data.TRUST_PROXY_HOPS ?? 0,
  };
}

export const environment = parseEnvironment(process.env);
