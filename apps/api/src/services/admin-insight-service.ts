import { ERROR_CODES, adminInsightGenerateResultSchema, adminInsightListSchema, adminInsightSchema, type AdminInsight, type AdminInsightGenerateBody, type AdminInsightGenerateResult, type AdminInsightList, type AdminInsightListQuery, type InsightStatus } from "@jewellery/contracts";
import { generateBusinessInsights, type InsightMetricSignals } from "@jewellery/reporting";

import { AppError } from "../errors/app-error.js";
import { reportingDayBoundary, shiftReportingDay } from "../lib/reporting-period.js";
import { AdminInsightRepository, type AdminInsightRepositoryPort, type InsightRecord } from "../repositories/admin-insight-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { AdminAnalyticsService, type AdminAnalyticsServicePort } from "./admin-analytics-service.js";

function toView(record: InsightRecord): AdminInsight {
  return adminInsightSchema.parse({
    comparisonPeriod: record.comparisonPeriod,
    confidence: record.confidence,
    generatedAt: record.generatedAt.toISOString(),
    id: record._id.toString(),
    insightKey: record.insightKey,
    observation: record.observation,
    priority: record.priority,
    ruleId: record.ruleId,
    status: record.status,
    subject: record.subject,
    suggestedExperiments: record.suggestedExperiments,
    supportingNumbers: record.supportingNumbers,
    title: record.title,
  });
}

export interface AdminInsightServicePort {
  generate(principal: AdminAuthenticatedPrincipal, input: AdminInsightGenerateBody): Promise<AdminInsightGenerateResult>;
  list(principal: AdminAuthenticatedPrincipal, query: AdminInsightListQuery): Promise<AdminInsightList>;
  setStatus(principal: AdminAuthenticatedPrincipal, insightId: string, status: InsightStatus): Promise<AdminInsight>;
}

export class AdminInsightService implements AdminInsightServicePort {
  private readonly analytics: AdminAnalyticsServicePort;
  private readonly now: () => Date;
  private readonly repository: AdminInsightRepositoryPort;

  public constructor(options: Readonly<{ analytics?: AdminAnalyticsServicePort; now?: () => Date; repository?: AdminInsightRepositoryPort }> = {}) {
    this.analytics = options.analytics ?? new AdminAnalyticsService();
    this.now = options.now ?? (() => new Date());
    this.repository = options.repository ?? new AdminInsightRepository();
  }

  public async generate(principal: AdminAuthenticatedPrincipal, input: AdminInsightGenerateBody): Promise<AdminInsightGenerateResult> {
    const dashboard = await this.analytics.getDashboard(principal, input);
    const metric = (key: string) => {
      const value = dashboard.metrics.find((candidate) => candidate.key === key);
      if (value === undefined) throw new Error(`Analytics metric ${key} is unavailable.`);
      return value;
    };
    const current: InsightMetricSignals = {
      cartAdds: metric("cart_adds").value,
      checkouts: metric("checkouts").value,
      conversionPercent: metric("conversion_percent").value,
      orders: metric("orders").value,
      productViews: dashboard.breakdowns.products.reduce((sum, product) => sum + product.views, 0),
      sessions: metric("sessions").value,
    };
    const previous: InsightMetricSignals = {
      cartAdds: metric("cart_adds").previousValue,
      checkouts: metric("checkouts").previousValue,
      conversionPercent: metric("conversion_percent").previousValue,
      orders: metric("orders").previousValue,
      productViews: metric("views").previousValue,
      sessions: metric("sessions").previousValue,
    };
    const [inventory, currentOrders, previousOrders] = await Promise.all([
      this.repository.loadInventorySignals(principal.brandId),
      this.repository.loadOrderSignals(principal.brandId, reportingDayBoundary(input.from, dashboard.timezone), reportingDayBoundary(shiftReportingDay(input.to, 1), dashboard.timezone)),
      this.repository.loadOrderSignals(principal.brandId, reportingDayBoundary(dashboard.previousRange.from, dashboard.timezone), reportingDayBoundary(shiftReportingDay(dashboard.previousRange.to, 1), dashboard.timezone)),
    ]);
    const rules = generateBusinessInsights({
      comparisonPeriod: { current: dashboard.range, previous: dashboard.previousRange },
      current,
      inventory,
      orders: { current: currentOrders, previous: previousOrders },
      previous,
      products: dashboard.breakdowns.products.map((product) => ({ cartAdds: product.cartAdds, id: product.key, label: product.label, views: product.views })),
      sources: dashboard.breakdowns.sources.map((source) => ({ checkouts: source.checkouts, id: source.key, label: source.label, sessions: source.sessions })),
    });
    const records = await this.repository.upsertGenerated(
      principal.brandId,
      new Date(`${input.from}T00:00:00.000Z`),
      new Date(`${input.to}T00:00:00.000Z`),
      this.now(),
      rules,
    );
    return adminInsightGenerateResultSchema.parse({ generated: records.map(toView), generatedCount: records.length });
  }

  public async list(principal: AdminAuthenticatedPrincipal, query: AdminInsightListQuery): Promise<AdminInsightList> {
    const result = await this.repository.list(principal.brandId, query);
    return adminInsightListSchema.parse({
      items: result.items.map(toView),
      page: query.page,
      pageSize: query.pageSize,
      totalItems: result.totalItems,
      totalPages: result.totalItems === 0 ? 0 : Math.ceil(result.totalItems / query.pageSize),
    });
  }

  public async setStatus(principal: AdminAuthenticatedPrincipal, insightId: string, status: InsightStatus): Promise<AdminInsight> {
    const record = await this.repository.setStatus(principal.brandId, insightId, status);
    if (record === null) throw new AppError({ code: ERROR_CODES.NOT_FOUND, message: "Insight was not found.", statusCode: 404 });
    return toView(record);
  }
}
