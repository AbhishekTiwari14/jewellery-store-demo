import { z } from "zod";

import { adminAnalyticsQuerySchema } from "./admin-analytics.js";

export const BUSINESS_INSIGHT_RULE_IDS = [
  "high_views_low_cart",
  "checkout_drop_off",
  "payment_failures",
  "out_of_stock_demand",
  "low_stock",
  "declining_conversion",
  "elevated_refunds",
  "weak_traffic_source_conversion",
] as const;
export const insightRuleIdSchema = z.enum(BUSINESS_INSIGHT_RULE_IDS);
export type InsightRuleId = z.infer<typeof insightRuleIdSchema>;
export const insightStatusSchema = z.enum(["active", "dismissed", "resolved"]);
export const insightPrioritySchema = z.enum(["high", "medium", "low"]);
export const insightConfidenceLevelSchema = z.enum(["high", "medium", "low"]);

export const insightSupportingNumberSchema = z.object({
  key: z.string().min(1).max(100),
  label: z.string().min(1).max(160),
  unit: z.enum(["count", "percent", "units"]),
  value: z.number().nonnegative(),
}).strict();

export const adminInsightSchema = z.object({
  comparisonPeriod: z.object({ current: adminAnalyticsQuerySchema, previous: adminAnalyticsQuerySchema }).strict(),
  confidence: z.object({ basis: z.string().min(1).max(500), level: insightConfidenceLevelSchema, score: z.number().min(0).max(1) }).strict(),
  generatedAt: z.iso.datetime(),
  id: z.string().min(1),
  insightKey: z.string().min(1),
  observation: z.string().min(1).max(1_000),
  priority: insightPrioritySchema,
  ruleId: insightRuleIdSchema,
  status: insightStatusSchema,
  subject: z.object({ id: z.string().min(1), label: z.string().min(1).max(300), type: z.enum(["inventory", "product", "source", "store"]) }).strict(),
  suggestedExperiments: z.array(z.string().min(1).max(500)).min(1).max(5),
  supportingNumbers: z.array(insightSupportingNumberSchema).min(1).max(12),
  title: z.string().min(1).max(200),
}).strict();
export type AdminInsight = z.infer<typeof adminInsightSchema>;
export type InsightStatus = z.infer<typeof insightStatusSchema>;

export const adminInsightGenerateBodySchema = adminAnalyticsQuerySchema;
export type AdminInsightGenerateBody = z.infer<typeof adminInsightGenerateBodySchema>;

export const adminInsightListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  status: z.union([insightStatusSchema, z.literal("all")]).default("active"),
}).strict();
export type AdminInsightListQuery = z.infer<typeof adminInsightListQuerySchema>;

export const adminInsightListSchema = z.object({
  items: z.array(adminInsightSchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalItems: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
}).strict();
export type AdminInsightList = z.infer<typeof adminInsightListSchema>;

export const adminInsightParamsSchema = z.object({ insightId: z.string().regex(/^[a-f\d]{24}$/i) }).strict();
export type AdminInsightParams = z.infer<typeof adminInsightParamsSchema>;

export const adminInsightStateBodySchema = z.object({ status: insightStatusSchema }).strict();
export type AdminInsightStateBody = z.infer<typeof adminInsightStateBodySchema>;

export const adminInsightGenerateResultSchema = z.object({ generated: z.array(adminInsightSchema), generatedCount: z.number().int().nonnegative() }).strict();
export type AdminInsightGenerateResult = z.infer<typeof adminInsightGenerateResultSchema>;
