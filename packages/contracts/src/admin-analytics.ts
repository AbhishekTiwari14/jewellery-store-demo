import { z } from "zod";

import { moneyPaiseSchema } from "./money.js";

const dateSchema = z.iso.date();
const nonNegative = z.number().nonnegative();
const countSchema = z.number().int().nonnegative();

export const ADMIN_ANALYTICS_METRIC_KEYS = ["sessions", "views", "cart_adds", "checkouts", "orders", "revenue_paise", "aov_paise", "conversion_percent"] as const;
export const adminAnalyticsMetricKeySchema = z.enum(ADMIN_ANALYTICS_METRIC_KEYS);
export type AdminAnalyticsMetricKey = z.infer<typeof adminAnalyticsMetricKeySchema>;

export const adminAnalyticsQuerySchema = z.object({
  from: dateSchema,
  to: dateSchema,
}).strict().refine((value) => value.from <= value.to, { message: "From date must not be after to date.", path: ["from"] });
export type AdminAnalyticsQuery = z.infer<typeof adminAnalyticsQuerySchema>;

export const adminAnalyticsBackfillBodySchema = adminAnalyticsQuerySchema;
export type AdminAnalyticsBackfillBody = z.infer<typeof adminAnalyticsBackfillBodySchema>;

export const adminAnalyticsMetricSchema = z.object({
  changePercent: z.number().nullable(),
  definition: z.string().min(1),
  key: adminAnalyticsMetricKeySchema,
  label: z.string().min(1),
  previousValue: nonNegative,
  unit: z.enum(["count", "currency_paise", "percent"]),
  value: nonNegative,
}).strict();

export const adminAnalyticsDailyPointSchema = z.object({
  cartAdds: countSchema,
  checkouts: countSchema,
  day: dateSchema,
  orders: countSchema,
  revenuePaise: moneyPaiseSchema,
  sessions: countSchema,
  views: countSchema,
}).strict();

export const adminAnalyticsBreakdownRowSchema = z.object({
  cartAdds: countSchema,
  checkouts: countSchema.default(0),
  key: z.string().min(1),
  label: z.string().min(1),
  orders: countSchema,
  revenuePaise: moneyPaiseSchema,
  sessions: countSchema,
  views: countSchema,
}).strict();

export const adminAnalyticsFunnelStepSchema = z.object({
  count: countSchema,
  definition: z.string().min(1),
  key: z.enum(["sessions", "product_views", "cart_adds", "checkouts", "orders"]),
  label: z.string().min(1),
  ratePercent: z.number().min(0),
}).strict();

export const adminAnalyticsDashboardSchema = z.object({
  breakdowns: z.object({
    collections: z.array(adminAnalyticsBreakdownRowSchema),
    devices: z.array(adminAnalyticsBreakdownRowSchema),
    products: z.array(adminAnalyticsBreakdownRowSchema),
    sources: z.array(adminAnalyticsBreakdownRowSchema),
  }).strict(),
  daily: z.array(adminAnalyticsDailyPointSchema),
  funnel: z.array(adminAnalyticsFunnelStepSchema),
  generatedAt: z.iso.datetime(),
  hasData: z.boolean(),
  metrics: z.array(adminAnalyticsMetricSchema).length(ADMIN_ANALYTICS_METRIC_KEYS.length),
  previousRange: adminAnalyticsQuerySchema,
  range: adminAnalyticsQuerySchema,
  timezone: z.string().min(1),
}).strict();
export type AdminAnalyticsDashboard = z.infer<typeof adminAnalyticsDashboardSchema>;

export const adminAnalyticsBackfillResultSchema = z.object({
  daysProcessed: z.number().int().positive(),
  from: dateSchema,
  to: dateSchema,
}).strict();
export type AdminAnalyticsBackfillResult = z.infer<typeof adminAnalyticsBackfillResultSchema>;
