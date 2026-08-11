import { z } from "zod";

import { reportTypeSchema } from "./statuses.js";

const countSchema = z.number().int().nonnegative();
const dateSchema = z.iso.date();
const dateTimeSchema = z.iso.datetime();

export const cronRunStatusSchema = z.enum(["running", "completed", "partial_failed", "failed"]);
export type CronRunStatus = z.infer<typeof cronRunStatusSchema>;

export const cronErrorStageSchema = z.enum(["brand_discovery", "inventory_release", "rollup", "report_generation", "report_delivery"]);
export type CronErrorStage = z.infer<typeof cronErrorStageSchema>;

export const cronRunErrorSchema = z.object({
  brandId: z.string().nullable(),
  code: z.string().min(1).max(120),
  message: z.string().min(1).max(500),
  stage: cronErrorStageSchema,
}).strict();
export type CronRunError = z.infer<typeof cronRunErrorSchema>;

export const cronReportOutcomeSchema = z.object({
  reportId: z.string().nullable(),
  status: z.enum(["sent", "failed"]),
  type: reportTypeSchema,
}).strict();
export type CronReportOutcome = z.infer<typeof cronReportOutcomeSchema>;

export const cronBrandResultSchema = z.object({
  brandId: z.string().min(1),
  localDate: dateSchema,
  reports: z.array(cronReportOutcomeSchema),
  rollupDay: dateSchema,
  rollupGenerated: z.boolean(),
  status: z.enum(["completed", "failed"]),
  timezone: z.string().min(1).max(100),
}).strict();
export type CronBrandResult = z.infer<typeof cronBrandResultSchema>;

export const cronRunSummarySchema = z.object({
  brandsFailed: countSchema,
  brandsProcessed: countSchema,
  reportEmailsSent: countSchema,
  reportsFailed: countSchema,
  reportsGenerated: countSchema,
  reservationsAlreadyProcessed: countSchema,
  reservationsReleased: countSchema,
  reservationsScanned: countSchema,
  rollupsGenerated: countSchema,
}).strict();
export type CronRunSummary = z.infer<typeof cronRunSummarySchema>;

export const cronRunResultSchema = z.object({
  brandResults: z.array(cronBrandResultSchema),
  completedAt: dateTimeSchema.nullable(),
  duplicate: z.boolean(),
  errors: z.array(cronRunErrorSchema),
  id: z.string().min(1),
  runKey: dateSchema,
  startedAt: dateTimeSchema,
  status: cronRunStatusSchema,
  summary: cronRunSummarySchema,
}).strict();
export type CronRunResult = z.infer<typeof cronRunResultSchema>;

export const adminAutomationStatusSchema = z.object({
  enabled: z.boolean(),
  lastRun: z.object({
    completedAt: dateTimeSchema.nullable(),
    errors: z.array(cronRunErrorSchema),
    result: cronBrandResultSchema.nullable(),
    runKey: dateSchema,
    startedAt: dateTimeSchema,
    status: cronRunStatusSchema,
  }).strict().nullable(),
  recipientsConfigured: countSchema,
  schedule: z.string().min(1),
  timezone: z.string().min(1).max(100),
}).strict();
export type AdminAutomationStatus = z.infer<typeof adminAutomationStatusSchema>;
