import { adminReportSchema, type AdminAnalyticsBackfillBody, type AdminReport, type AdminReportGenerateBody, type AdminReportList, type AdminReportListQuery, type CronBrandResult, type CronRunError, type CronRunStatus, type CronRunSummary, type ReportDeliveryResult } from "@jewellery/contracts";
import { canonicalReportPeriod } from "@jewellery/reporting";
import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";

import type { CronBrand, CronRepositoryPort, CronRunRecord } from "../repositories/cron-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import type { AdminReportServicePort } from "./admin-report-service.js";
import { CronService, dueReportTypes } from "./cron-service.js";
import type { ReportDeliveryServicePort } from "./report-delivery-service.js";

const BRAND_A = "507f1f77bcf86cd799439011";
const BRAND_B = "507f1f77bcf86cd799439012";
class FakeCronRepository implements CronRepositoryPort {
  public readonly completeDays = new Set<string>();
  public record: CronRunRecord | null = null;
  public constructor(public brands: readonly CronBrand[] = [{ brandId: BRAND_A, name: "Fixture A", reportRecipientsCount: 1, timezone: "UTC" }]) {}
  public async claim(runKey: string, startedAt: Date, summary: CronRunSummary) {
    if (this.record !== null) return { record: this.record, shouldRun: false };
    this.record = { _id: new Types.ObjectId(), brandResults: [], completedAt: null, errors: [], runKey: new Date(`${runKey}T00:00:00.000Z`), startedAt, status: "running", summary };
    return { record: this.record, shouldRun: true };
  }
  public async complete(_runId: string, input: Readonly<{ brandResults: readonly CronBrandResult[]; completedAt: Date; errors: readonly CronRunError[]; status: CronRunStatus; summary: CronRunSummary }>) { if (this.record === null) throw new Error("No run"); this.record = { ...this.record, ...input }; return this.record; }
  public async findBrand(brandId: string) { return this.brands.find((brand) => brand.brandId === brandId) ?? null; }
  public async findLatestForBrand(_brandId: string) { return this.record; }
  public async isRollupComplete(brandId: string, day: string) { return this.completeDays.has(`${brandId}:${day}`); }
  public async listBrands() { return this.brands; }
}

class FakeReportService implements AdminReportServicePort {
  public readonly generated: AdminReportGenerateBody[] = [];
  public failingBrandId: string | null = null;
  public async generate(principal: AdminAuthenticatedPrincipal, input: AdminReportGenerateBody): Promise<AdminReport> {
    this.generated.push(input); if (principal.brandId === this.failingBrandId) throw new Error("Report fixtures unavailable");
    const period = canonicalReportPeriod(input.type, input.anchorDate);
    return adminReportSchema.parse({ createdAt: "2026-08-01T00:00:00.000Z", errorMessage: null, generatedAt: "2026-08-01T00:00:00.000Z", id: new Types.ObjectId().toString(), period, snapshot: { comparisons: [], executiveSummary: "Automated fixture report.", funnel: [], insights: [], inventoryRisks: [], kpis: [], previousPeriod: period, products: [], sources: [], timezone: "UTC" }, status: "ready", type: input.type, updatedAt: "2026-08-01T00:00:00.000Z", version: 1 });
  }
  public async get(_principal: AdminAuthenticatedPrincipal, _reportId: string): Promise<AdminReport> { throw new Error("Not used"); }
  public async list(_principal: AdminAuthenticatedPrincipal, _query: AdminReportListQuery): Promise<AdminReportList> { return { items: [], page: 1, pageSize: 20, totalItems: 0, totalPages: 0 }; }
  public async regenerate(_principal: AdminAuthenticatedPrincipal, _reportId: string): Promise<AdminReport> { throw new Error("Not used"); }
}

class FakeDeliveryService implements ReportDeliveryServicePort {
  public readonly delivered: { brandId: string; key: string; type: string }[] = [];
  public failingBrandId: string | null = null;
  public async deliver(principal: AdminAuthenticatedPrincipal, _reportId: string, body: Readonly<{ idempotencyKey: string }>, _kind: "initial" | "resend"): Promise<ReportDeliveryResult> {
    this.delivered.push({ brandId: principal.brandId, key: body.idempotencyKey, type: body.idempotencyKey.split("-")[3] ?? "" });
    if (principal.brandId === this.failingBrandId) throw new Error("Email provider unavailable");
    return { failedCount: 0, items: [{ attemptedAt: "2026-08-01T00:00:00.000Z", attemptNumber: 1, errorCode: null, id: new Types.ObjectId().toString(), kind: "initial", provider: "test", providerMessageId: "provider-1", recipientHash: "abcdef123456", sentAt: "2026-08-01T00:00:00.000Z", status: "sent" }], sentCount: 1, skippedCount: 0 };
  }
  public async download(_principal: AdminAuthenticatedPrincipal, _reportId: string) { return { content: Buffer.from(""), filename: "report.pdf" }; }
  public async list(_principal: AdminAuthenticatedPrincipal, _reportId: string) { return { items: [] }; }
}

function fixture(now: string, brands?: readonly CronBrand[]) {
  const repository = new FakeCronRepository(brands); const reports = new FakeReportService(); const delivery = new FakeDeliveryService();
  const backfill = vi.fn(async (principal: AdminAuthenticatedPrincipal, input: AdminAnalyticsBackfillBody) => { repository.completeDays.add(`${principal.brandId}:${input.from}`); return { daysProcessed: 1, from: input.from, to: input.to }; });
  const releaseExpiredReservations = vi.fn().mockResolvedValue({ alreadyProcessedCount: 0, releasedCount: 2, scannedCount: 2 });
  const connect = vi.fn().mockResolvedValue(undefined);
  const service = new CronService({ analytics: { backfill }, connect, cronEnabled: true, delivery, inventory: { releaseExpiredReservations }, now: () => new Date(now), reports, repository });
  return { backfill, connect, delivery, releaseExpiredReservations, reports, repository, service };
}

describe("CronService", () => {
  it("generates daily and previous-week reports on a brand-local Monday", async () => {
    const test = fixture("2026-08-09T12:00:00.000Z", [{ brandId: BRAND_A, name: "Fixture A", reportRecipientsCount: 1, timezone: "Pacific/Kiritimati" }]);
    const run = await test.service.run();
    expect(dueReportTypes("2026-08-10")).toEqual(["daily", "weekly"]);
    expect(test.reports.generated).toEqual([{ anchorDate: "2026-08-09", type: "daily" }, { anchorDate: "2026-08-09", type: "weekly" }]);
    expect(run).toMatchObject({ duplicate: false, status: "completed", summary: { reportEmailsSent: 2, reportsGenerated: 2, rollupsGenerated: 1 } });
    expect(run.brandResults[0]?.reports.map((report) => report.type)).toEqual(["daily", "weekly"]);
  });

  it("adds the previous-month report on the first day of a brand month", async () => {
    const test = fixture("2026-08-31T12:00:00.000Z", [{ brandId: BRAND_A, name: "Fixture A", reportRecipientsCount: 1, timezone: "Pacific/Kiritimati" }]);
    await test.service.run();
    expect(dueReportTypes("2026-09-01")).toEqual(["daily", "monthly"]);
    expect(test.reports.generated).toEqual([{ anchorDate: "2026-08-31", type: "daily" }, { anchorDate: "2026-08-31", type: "monthly" }]);
  });

  it("returns the stored run for a duplicate invocation without repeating side effects", async () => {
    const test = fixture("2026-08-11T12:00:00.000Z");
    const first = await test.service.run(); const duplicate = await test.service.run();
    expect(first.duplicate).toBe(false); expect(duplicate.duplicate).toBe(true);
    expect(test.reports.generated).toHaveLength(1); expect(test.delivery.delivered).toHaveLength(1);
    expect(test.releaseExpiredReservations).toHaveBeenCalledOnce(); expect(test.connect).toHaveBeenCalledTimes(2);
  });

  it("records a partial failure and continues processing the other brand", async () => {
    const brands = [{ brandId: BRAND_A, name: "Fixture A", reportRecipientsCount: 1, timezone: "UTC" }, { brandId: BRAND_B, name: "Fixture B", reportRecipientsCount: 1, timezone: "Asia/Kolkata" }] as const;
    const test = fixture("2026-08-11T12:00:00.000Z", brands); test.delivery.failingBrandId = BRAND_A;
    const run = await test.service.run();
    expect(run.status).toBe("partial_failed"); expect(run.summary).toMatchObject({ brandsFailed: 1, brandsProcessed: 2, reportsFailed: 1 });
    expect(run.errors).toEqual(expect.arrayContaining([expect.objectContaining({ brandId: BRAND_A, stage: "report_delivery" })]));
    expect(run.brandResults.find((brand) => brand.brandId === BRAND_B)?.status).toBe("completed");
    expect(test.delivery.delivered.map((item) => item.brandId)).toEqual([BRAND_A, BRAND_B]);
  });
});
