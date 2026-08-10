import { ERROR_CODES, adminReportListSchema, adminReportSchema, reportSnapshotSchema, type AdminReport, type AdminReportGenerateBody, type AdminReportList, type AdminReportListQuery } from "@jewellery/contracts";
import { buildReportSnapshot, canonicalReportPeriod } from "@jewellery/reporting";

import { AppError } from "../errors/app-error.js";
import { AdminInsightRepository, type AdminInsightRepositoryPort } from "../repositories/admin-insight-repository.js";
import { AdminReportRepository, type AdminReportRecord, type AdminReportRepositoryPort } from "../repositories/admin-report-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { AdminAnalyticsService, type AdminAnalyticsServicePort } from "./admin-analytics-service.js";
import { AdminInsightService, type AdminInsightServicePort } from "./admin-insight-service.js";

function period(record: AdminReportRecord) { return { from: record.periodStart.toISOString().slice(0, 10), to: record.periodEnd.toISOString().slice(0, 10) }; }

function toView(record: AdminReportRecord): AdminReport {
  return adminReportSchema.parse({
    createdAt: record.createdAt.toISOString(), errorMessage: record.errorMessage ?? null, generatedAt: record.generatedAt?.toISOString() ?? null,
    id: record._id.toString(), period: period(record), snapshot: record.snapshot ?? null, status: record.status,
    type: record.type, updatedAt: record.updatedAt.toISOString(), version: record.version,
  });
}

export interface AdminReportServicePort {
  generate(principal: AdminAuthenticatedPrincipal, input: AdminReportGenerateBody): Promise<AdminReport>;
  get(principal: AdminAuthenticatedPrincipal, reportId: string): Promise<AdminReport>;
  list(principal: AdminAuthenticatedPrincipal, query: AdminReportListQuery): Promise<AdminReportList>;
  regenerate(principal: AdminAuthenticatedPrincipal, reportId: string): Promise<AdminReport>;
}

export class AdminReportService implements AdminReportServicePort {
  private readonly analytics: AdminAnalyticsServicePort;
  private readonly insights: AdminInsightServicePort;
  private readonly insightRepository: AdminInsightRepositoryPort;
  private readonly now: () => Date;
  private readonly reports: AdminReportRepositoryPort;

  public constructor(options: Readonly<{ analytics?: AdminAnalyticsServicePort; insightRepository?: AdminInsightRepositoryPort; insights?: AdminInsightServicePort; now?: () => Date; reports?: AdminReportRepositoryPort }> = {}) {
    this.analytics = options.analytics ?? new AdminAnalyticsService();
    this.insights = options.insights ?? new AdminInsightService({ analytics: this.analytics });
    this.insightRepository = options.insightRepository ?? new AdminInsightRepository();
    this.now = options.now ?? (() => new Date());
    this.reports = options.reports ?? new AdminReportRepository();
  }

  public async generate(principal: AdminAuthenticatedPrincipal, input: AdminReportGenerateBody): Promise<AdminReport> {
    const started = await this.reports.beginGeneration(principal.brandId, input.type, canonicalReportPeriod(input.type, input.anchorDate));
    if (!started.shouldGenerate) return toView(started.record);
    return this.run(principal, started.record);
  }

  public async regenerate(principal: AdminAuthenticatedPrincipal, reportId: string): Promise<AdminReport> {
    const started = await this.reports.beginRegeneration(principal.brandId, reportId);
    if (started === null) throw this.notFound();
    return this.run(principal, started);
  }

  private async run(principal: AdminAuthenticatedPrincipal, record: AdminReportRecord): Promise<AdminReport> {
    try {
      const reportPeriod = period(record);
      const dashboard = await this.analytics.getDashboard(principal, reportPeriod);
      const [generatedInsights, inventory] = await Promise.all([
        this.insights.generate(principal, reportPeriod),
        this.insightRepository.loadInventorySignals(principal.brandId),
      ]);
      const snapshot = reportSnapshotSchema.parse(buildReportSnapshot({ dashboard, insights: generatedInsights.generated, inventory }));
      const completed = await this.reports.complete(principal.brandId, record._id.toString(), record.version, snapshot, this.now());
      if (completed !== null) return toView(completed);
      const superseded = await this.reports.findById(principal.brandId, record._id.toString());
      if (superseded === null) throw this.notFound();
      return toView(superseded);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message.slice(0, 1_000) : "Report generation failed unexpectedly.";
      await this.reports.fail(principal.brandId, record._id.toString(), record.version, message);
      throw error;
    }
  }

  public async get(principal: AdminAuthenticatedPrincipal, reportId: string): Promise<AdminReport> {
    const record = await this.reports.findById(principal.brandId, reportId);
    if (record === null) throw this.notFound();
    return toView(record);
  }

  public async list(principal: AdminAuthenticatedPrincipal, query: AdminReportListQuery): Promise<AdminReportList> {
    const result = await this.reports.list(principal.brandId, query);
    return adminReportListSchema.parse({
      items: result.items.map((record) => {
        const view = toView(record);
        return {
          createdAt: view.createdAt, errorMessage: view.errorMessage, executiveSummary: view.snapshot?.executiveSummary ?? null,
          generatedAt: view.generatedAt, id: view.id, period: view.period, status: view.status,
          timezone: view.snapshot?.timezone ?? null, type: view.type, updatedAt: view.updatedAt, version: view.version,
        };
      }),
      page: query.page, pageSize: query.pageSize, totalItems: result.totalItems,
      totalPages: result.totalItems === 0 ? 0 : Math.ceil(result.totalItems / query.pageSize),
    });
  }

  private notFound(): AppError { return new AppError({ code: ERROR_CODES.NOT_FOUND, message: "Report was not found.", statusCode: 404 }); }
}
