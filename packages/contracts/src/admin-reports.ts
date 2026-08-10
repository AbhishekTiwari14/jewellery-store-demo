import { z } from "zod";

import { adminAnalyticsBreakdownRowSchema, adminAnalyticsFunnelStepSchema, adminAnalyticsMetricKeySchema, adminAnalyticsQuerySchema } from "./admin-analytics.js";
import { adminInsightSchema } from "./admin-insights.js";
import { reportTypeSchema } from "./statuses.js";

const dateSchema = z.iso.date();
const dateTimeSchema = z.iso.datetime();
const countSchema = z.number().int().nonnegative();

export const reportGenerationStatusSchema = z.enum(["pending", "generating", "ready", "failed"]);
export type ReportGenerationStatus = z.infer<typeof reportGenerationStatusSchema>;

export const reportKpiSchema = z.object({
  definition: z.string().min(1),
  key: adminAnalyticsMetricKeySchema,
  label: z.string().min(1),
  unit: z.enum(["count", "currency_paise", "percent"]),
  value: z.number().nonnegative(),
}).strict();

export const reportComparisonSchema = reportKpiSchema.extend({
  changePercent: z.number().nullable(),
  previousValue: z.number().nonnegative(),
}).strict();

export const reportInventoryRiskSchema = z.object({
  available: countSchema,
  id: z.string().min(1),
  label: z.string().min(1).max(300),
  lowStockThreshold: countSchema,
  risk: z.enum(["low_stock", "out_of_stock"]),
  sku: z.string().min(1).max(160),
}).strict();

export const reportSnapshotSchema = z.object({
  comparisons: z.array(reportComparisonSchema),
  executiveSummary: z.string().min(1).max(2_000),
  funnel: z.array(adminAnalyticsFunnelStepSchema),
  insights: z.array(adminInsightSchema),
  inventoryRisks: z.array(reportInventoryRiskSchema),
  kpis: z.array(reportKpiSchema),
  previousPeriod: adminAnalyticsQuerySchema,
  products: z.array(adminAnalyticsBreakdownRowSchema),
  sources: z.array(adminAnalyticsBreakdownRowSchema),
  timezone: z.string().min(1).max(100),
}).strict();
export type ReportSnapshot = z.infer<typeof reportSnapshotSchema>;

export const adminReportSchema = z.object({
  createdAt: dateTimeSchema,
  errorMessage: z.string().nullable(),
  generatedAt: dateTimeSchema.nullable(),
  id: z.string().min(1),
  period: adminAnalyticsQuerySchema,
  snapshot: reportSnapshotSchema.nullable(),
  status: reportGenerationStatusSchema,
  type: reportTypeSchema,
  updatedAt: dateTimeSchema,
  version: z.number().int().positive(),
}).strict();
export type AdminReport = z.infer<typeof adminReportSchema>;

export const adminReportListItemSchema = adminReportSchema.omit({ snapshot: true }).extend({
  executiveSummary: z.string().nullable(),
  timezone: z.string().nullable(),
}).strict();
export type AdminReportListItem = z.infer<typeof adminReportListItemSchema>;

export const adminReportGenerateBodySchema = z.object({
  anchorDate: dateSchema,
  type: reportTypeSchema,
}).strict();
export type AdminReportGenerateBody = z.infer<typeof adminReportGenerateBodySchema>;

export const adminReportListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  status: reportGenerationStatusSchema.optional(),
  type: reportTypeSchema.optional(),
}).strict();
export type AdminReportListQuery = z.infer<typeof adminReportListQuerySchema>;

export const adminReportListSchema = z.object({
  items: z.array(adminReportListItemSchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalItems: countSchema,
  totalPages: countSchema,
}).strict();
export type AdminReportList = z.infer<typeof adminReportListSchema>;

export const adminReportParamsSchema = z.object({ reportId: z.string().regex(/^[a-f\d]{24}$/i) }).strict();
export type AdminReportParams = z.infer<typeof adminReportParamsSchema>;

export const reportDeliveryKindSchema = z.enum(["initial", "resend"]);
export type ReportDeliveryKind = z.infer<typeof reportDeliveryKindSchema>;

export const reportDeliveryStatusSchema = z.enum(["pending", "sent", "failed"]);
export type ReportDeliveryStatus = z.infer<typeof reportDeliveryStatusSchema>;

export const adminReportDeliveryBodySchema = z.object({
  idempotencyKey: z.string().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/),
}).strict();
export type AdminReportDeliveryBody = z.infer<typeof adminReportDeliveryBodySchema>;

export const reportDeliveryAttemptSchema = z.object({
  attemptedAt: dateTimeSchema,
  attemptNumber: z.number().int().positive(),
  errorCode: z.string().nullable(),
  id: z.string().min(1),
  kind: reportDeliveryKindSchema,
  provider: z.enum(["console", "resend", "test"]),
  providerMessageId: z.string().nullable(),
  recipientHash: z.string().regex(/^[a-f\d]{12}$/),
  sentAt: dateTimeSchema.nullable(),
  status: reportDeliveryStatusSchema,
}).strict();
export type ReportDeliveryAttempt = z.infer<typeof reportDeliveryAttemptSchema>;

export const reportDeliveryListSchema = z.object({
  items: z.array(reportDeliveryAttemptSchema),
}).strict();
export type ReportDeliveryList = z.infer<typeof reportDeliveryListSchema>;

export const reportDeliveryResultSchema = z.object({
  failedCount: countSchema,
  items: z.array(reportDeliveryAttemptSchema),
  skippedCount: countSchema,
  sentCount: countSchema,
}).strict();
export type ReportDeliveryResult = z.infer<typeof reportDeliveryResultSchema>;
