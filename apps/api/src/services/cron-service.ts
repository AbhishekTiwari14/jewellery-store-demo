import { ERROR_CODES, adminAutomationStatusSchema, cronRunResultSchema, type AdminAutomationStatus, type CronBrandResult, type CronErrorStage, type CronReportOutcome, type CronRunError, type CronRunResult, type CronRunStatus, type CronRunSummary, type ReportType } from "@jewellery/contracts";

import { connectToDatabase } from "../db/connection.js";
import { AppError } from "../errors/app-error.js";
import { reportingDayInTimezone, shiftReportingDay } from "../lib/reporting-period.js";
import { CronRepository, type CronBrand, type CronRepositoryPort, type CronRunRecord } from "../repositories/cron-repository.js";
import type { AdminAnalyticsServicePort } from "./admin-analytics-service.js";
import { AdminAnalyticsService } from "./admin-analytics-service.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import type { AdminReportServicePort } from "./admin-report-service.js";
import { AdminReportService } from "./admin-report-service.js";
import type { InventoryServicePort } from "./inventory-service.js";
import { InventoryService } from "./inventory-service.js";
import type { ReportDeliveryServicePort } from "./report-delivery-service.js";

export const DAILY_CRON_SCHEDULE = "0 12 * * *";
const RESERVATION_BATCH_SIZE = 500;
const MAX_RESERVATION_BATCHES = 20;

const EMPTY_SUMMARY: CronRunSummary = {
  brandsFailed: 0, brandsProcessed: 0, reportEmailsSent: 0, reportsFailed: 0, reportsGenerated: 0,
  reservationsAlreadyProcessed: 0, reservationsReleased: 0, reservationsScanned: 0, rollupsGenerated: 0,
};

export function dueReportTypes(localDate: string): readonly ReportType[] {
  const date = new Date(`${localDate}T00:00:00.000Z`);
  return ["daily", ...(date.getUTCDay() === 1 ? ["weekly" as const] : []), ...(date.getUTCDate() === 1 ? ["monthly" as const] : [])];
}

function principal(brand: CronBrand, now: Date): AdminAuthenticatedPrincipal {
  return {
    brandId: brand.brandId, brandName: brand.name, expiresAt: new Date(now.getTime() + 60 * 60 * 1_000),
    permissions: ["analytics.view", "analytics.backfill", "reports.view", "reports.generate"], sessionId: "000000000000000000000000",
    user: { email: "automation@system.invalid", id: "000000000000000000000001", name: "Report automation", role: "owner" },
  };
}

function error(stage: CronErrorStage, caught: unknown, brandId: string | null): CronRunError {
  const code = typeof caught === "object" && caught !== null && "code" in caught && typeof caught.code === "string" ? caught.code : caught instanceof Error ? caught.name : "UnknownCronError";
  const message = caught instanceof Error ? caught.message : "An unknown automation error occurred.";
  return { brandId, code: code.slice(0, 120), message: message.slice(0, 500), stage };
}

function result(record: CronRunRecord, duplicate: boolean): CronRunResult {
  return cronRunResultSchema.parse({
    brandResults: record.brandResults, completedAt: record.completedAt?.toISOString() ?? null, duplicate,
    errors: record.errors, id: record._id.toString(), runKey: record.runKey.toISOString().slice(0, 10),
    startedAt: record.startedAt.toISOString(), status: record.status, summary: record.summary,
  });
}

type CronServiceOptions = Readonly<{
  analytics?: Pick<AdminAnalyticsServicePort, "backfill">;
  connect?: () => Promise<unknown>;
  cronEnabled: boolean;
  delivery: ReportDeliveryServicePort;
  inventory?: Pick<InventoryServicePort, "releaseExpiredReservations">;
  now?: () => Date;
  reports?: AdminReportServicePort;
  repository?: CronRepositoryPort;
}>;

export interface CronServicePort {
  run(): Promise<CronRunResult>;
  status(principal: AdminAuthenticatedPrincipal): Promise<AdminAutomationStatus>;
}

export class CronService implements CronServicePort {
  private readonly analytics: Pick<AdminAnalyticsServicePort, "backfill">;
  private readonly connect: () => Promise<unknown>;
  private readonly cronEnabled: boolean;
  private readonly delivery: ReportDeliveryServicePort;
  private readonly inventory: Pick<InventoryServicePort, "releaseExpiredReservations">;
  private readonly now: () => Date;
  private readonly reports: AdminReportServicePort;
  private readonly repository: CronRepositoryPort;

  public constructor(options: CronServiceOptions) {
    this.analytics = options.analytics ?? new AdminAnalyticsService();
    this.connect = options.connect ?? connectToDatabase;
    this.cronEnabled = options.cronEnabled;
    this.delivery = options.delivery;
    this.inventory = options.inventory ?? new InventoryService();
    this.now = options.now ?? (() => new Date());
    this.reports = options.reports ?? new AdminReportService();
    this.repository = options.repository ?? new CronRepository();
  }

  public async run(): Promise<CronRunResult> {
    await this.connect();
    const startedAt = this.now();
    const runKey = startedAt.toISOString().slice(0, 10);
    const claim = await this.repository.claim(runKey, startedAt, EMPTY_SUMMARY);
    if (!claim.shouldRun) return result(claim.record, true);

    const summary: CronRunSummary = { ...EMPTY_SUMMARY };
    const errors: CronRunError[] = [];
    const brandResults: CronBrandResult[] = [];

    try {
      for (let batch = 0; batch < MAX_RESERVATION_BATCHES; batch += 1) {
        const released = await this.inventory.releaseExpiredReservations(RESERVATION_BATCH_SIZE);
        summary.reservationsAlreadyProcessed += released.alreadyProcessedCount;
        summary.reservationsReleased += released.releasedCount;
        summary.reservationsScanned += released.scannedCount;
        if (released.scannedCount < RESERVATION_BATCH_SIZE) break;
      }
    } catch (caught: unknown) { errors.push(error("inventory_release", caught, null)); }

    let brands: readonly CronBrand[];
    try { brands = await this.repository.listBrands(); }
    catch (caught: unknown) {
      errors.push(error("brand_discovery", caught, null));
      const completed = await this.repository.complete(claim.record._id.toString(), { brandResults, completedAt: this.now(), errors, status: "failed", summary });
      return result(completed, false);
    }

    for (const brand of brands) {
      const brandErrors: CronRunError[] = [];
      const reports: CronReportOutcome[] = [];
      const localDate = reportingDayInTimezone(startedAt, brand.timezone);
      const rollupDay = shiftReportingDay(localDate, -1);
      const systemPrincipal = principal(brand, startedAt);
      let rollupGenerated = false;
      summary.brandsProcessed += 1;

      try {
        if (!(await this.repository.isRollupComplete(brand.brandId, rollupDay))) {
          await this.analytics.backfill(systemPrincipal, { from: rollupDay, to: rollupDay });
          rollupGenerated = true; summary.rollupsGenerated += 1;
        }
      } catch (caught: unknown) { brandErrors.push(error("rollup", caught, brand.brandId)); }

      for (const type of dueReportTypes(localDate)) {
        let reportId: string | null = null;
        try {
          const report = await this.reports.generate(systemPrincipal, { anchorDate: rollupDay, type });
          reportId = report.id;
          if (report.status !== "ready") throw new Error(`The ${type} report is ${report.status}.`);
          summary.reportsGenerated += 1;
          try {
            const delivered = await this.delivery.deliver(systemPrincipal, report.id, { idempotencyKey: `cron-${brand.brandId}-${type}-${report.period.to}-v${report.version}` }, "initial");
            if (delivered.failedCount > 0 || delivered.sentCount === 0) throw new Error(`${type} report delivery did not reach every configured recipient.`);
            summary.reportEmailsSent += Math.max(0, delivered.sentCount - delivered.skippedCount);
            reports.push({ reportId, status: "sent", type });
          } catch (caught: unknown) {
            summary.reportsFailed += 1; brandErrors.push(error("report_delivery", caught, brand.brandId)); reports.push({ reportId, status: "failed", type });
          }
        } catch (caught: unknown) {
          summary.reportsFailed += 1; brandErrors.push(error("report_generation", caught, brand.brandId)); reports.push({ reportId, status: "failed", type });
        }
      }

      errors.push(...brandErrors);
      if (brandErrors.length > 0) summary.brandsFailed += 1;
      brandResults.push({ brandId: brand.brandId, localDate, reports, rollupDay, rollupGenerated, status: brandErrors.length === 0 ? "completed" : "failed", timezone: brand.timezone });
    }

    const status: CronRunStatus = errors.length === 0 ? "completed" : brandResults.length === 0 ? "failed" : "partial_failed";
    const completed = await this.repository.complete(claim.record._id.toString(), { brandResults, completedAt: this.now(), errors, status, summary });
    return result(completed, false);
  }

  public async status(admin: AdminAuthenticatedPrincipal): Promise<AdminAutomationStatus> {
    const [brand, latest] = await Promise.all([this.repository.findBrand(admin.brandId), this.repository.findLatestForBrand(admin.brandId)]);
    if (brand === null) throw new AppError({ code: ERROR_CODES.NOT_FOUND, message: "Brand automation settings were not found.", statusCode: 404 });
    const brandResult = latest?.brandResults.find((entry) => entry.brandId === admin.brandId) ?? null;
    return adminAutomationStatusSchema.parse({
      enabled: this.cronEnabled,
      lastRun: latest === null ? null : {
        completedAt: latest.completedAt?.toISOString() ?? null,
        errors: latest.errors.filter((entry) => entry.brandId === null || entry.brandId === admin.brandId), result: brandResult,
        runKey: latest.runKey.toISOString().slice(0, 10), startedAt: latest.startedAt.toISOString(), status: latest.status,
      },
      recipientsConfigured: brand.reportRecipientsCount, schedule: DAILY_CRON_SCHEDULE, timezone: brand.timezone,
    });
  }
}
