import { ERROR_CODES, adminAnalyticsBackfillResultSchema, adminAnalyticsDashboardSchema, type AdminAnalyticsBackfillBody, type AdminAnalyticsBackfillResult, type AdminAnalyticsDashboard, type AdminAnalyticsMetricKey, type AdminAnalyticsQuery } from "@jewellery/contracts";
import { calculateDailyMetrics, percentageChange, type DailyMetricKey, type MetricDimension } from "@jewellery/reporting";

import { AppError } from "../errors/app-error.js";
import { previousReportingPeriod, reportingDateKeys, reportingDayBoundary, reportingDayInTimezone, shiftReportingDay } from "../lib/reporting-period.js";
import { AdminAnalyticsRepository, type AdminAnalyticsRepositoryPort, type StoredRollup } from "../repositories/admin-analytics-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";

const METRICS: Readonly<Record<AdminAnalyticsMetricKey, Readonly<{ definition: string; label: string; unit: "count" | "currency_paise" | "percent" }>>> = {
  sessions: { definition: "Unique consented session IDs observed during the selected period.", label: "Sessions", unit: "count" },
  views: { definition: "Store Viewed events recorded after analytics consent.", label: "Store views", unit: "count" },
  cart_adds: { definition: "Validated Add To Cart events; this is an action count, not distinct carts.", label: "Cart additions", unit: "count" },
  checkouts: { definition: "Validated Checkout Started events.", label: "Checkouts", unit: "count" },
  orders: { definition: "Orders whose trusted payment status is paid and placed date is in the period.", label: "Paid orders", unit: "count" },
  revenue_paise: { definition: "Sum of immutable trusted totals for paid orders, stored in integer paise.", label: "Revenue", unit: "currency_paise" },
  aov_paise: { definition: "Revenue divided by paid orders, rounded to the nearest paise.", label: "Average order value", unit: "currency_paise" },
  conversion_percent: { definition: "Paid orders divided by unique consented sessions. Orders without a consented session remain in orders and revenue.", label: "Conversion", unit: "percent" },
};

function sum(rows: readonly StoredRollup[], metric: DailyMetricKey, dimension: MetricDimension = "all"): number {
  return rows.filter((row) => row.dimension === dimension && row.metric === metric).reduce((total, row) => total + row.value, 0);
}

function totals(rows: readonly StoredRollup[]) {
  const sessions = sum(rows, "sessions");
  const orders = sum(rows, "orders");
  const revenue = sum(rows, "revenue_paise");
  return {
    aov_paise: orders === 0 ? 0 : Math.round(revenue / orders),
    cart_adds: sum(rows, "cart_adds"),
    checkouts: sum(rows, "checkouts"),
    conversion_percent: sessions === 0 ? 0 : Number(((orders / sessions) * 100).toFixed(2)),
    orders,
    revenue_paise: revenue,
    sessions,
    views: sum(rows, "views"),
  } satisfies Record<AdminAnalyticsMetricKey, number>;
}

function breakdown(rows: readonly StoredRollup[], dimension: Exclude<MetricDimension, "all">) {
  const keys = new Map<string, string>();
  for (const row of rows) if (row.dimension === dimension) keys.set(row.dimensionValue, row.label);
  return [...keys].map(([key, label]) => {
    const selected = rows.filter((row) => row.dimension === dimension && row.dimensionValue === key);
    return { cartAdds: sum(selected, "cart_adds", dimension), checkouts: sum(selected, "checkouts", dimension), key, label, orders: sum(selected, "orders", dimension), revenuePaise: sum(selected, "revenue_paise", dimension), sessions: sum(selected, "sessions", dimension), views: sum(selected, "views", dimension) };
  }).sort((left, right) => (right.revenuePaise + right.views + right.sessions) - (left.revenuePaise + left.views + left.sessions)).slice(0, 20);
}

export interface AdminAnalyticsServicePort {
  backfill(principal: AdminAuthenticatedPrincipal, input: AdminAnalyticsBackfillBody): Promise<AdminAnalyticsBackfillResult>;
  getDashboard(principal: AdminAuthenticatedPrincipal, query: AdminAnalyticsQuery): Promise<AdminAnalyticsDashboard>;
}

export class AdminAnalyticsService implements AdminAnalyticsServicePort {
  private readonly now: () => Date;
  private readonly repository: AdminAnalyticsRepositoryPort;
  public constructor(options: Readonly<{ now?: () => Date; repository?: AdminAnalyticsRepositoryPort }> = {}) {
    this.now = options.now ?? (() => new Date());
    this.repository = options.repository ?? new AdminAnalyticsRepository();
  }

  private async timezone(brandId: string): Promise<string> {
    const timezone = await this.repository.getBrandTimezone(brandId);
    if (timezone === null) throw new AppError({ code: ERROR_CODES.NOT_FOUND, message: "Brand analytics settings were not found.", statusCode: 404 });
    return timezone;
  }

  private validateRange(range: AdminAnalyticsQuery, limit: number): string[] {
    const days = reportingDateKeys(range.from, range.to);
    if (days.length > limit) throw new AppError({ code: ERROR_CODES.VALIDATION_ERROR, message: `Analytics range must not exceed ${limit} days.`, statusCode: 400 });
    return days;
  }

  private async rebuildDays(brandId: string, timezone: string, days: readonly string[]): Promise<void> {
    for (const day of days) {
      const inputs = await this.repository.loadInputs(brandId, reportingDayBoundary(day, timezone), reportingDayBoundary(shiftReportingDay(day, 1), timezone));
      await this.repository.replaceDay(brandId, day, calculateDailyMetrics(inputs.events, inputs.orders).rows);
    }
  }

  public async backfill(principal: AdminAuthenticatedPrincipal, input: AdminAnalyticsBackfillBody): Promise<AdminAnalyticsBackfillResult> {
    const days = this.validateRange(input, 366);
    await this.rebuildDays(principal.brandId, await this.timezone(principal.brandId), days);
    return adminAnalyticsBackfillResultSchema.parse({ daysProcessed: days.length, ...input });
  }

  public async getDashboard(principal: AdminAuthenticatedPrincipal, query: AdminAnalyticsQuery): Promise<AdminAnalyticsDashboard> {
    const days = this.validateRange(query, 93);
    const timezone = await this.timezone(principal.brandId);
    const previous = previousReportingPeriod(query);
    const allDays = [...reportingDateKeys(previous.from, previous.to), ...days];
    const complete = await this.repository.completedDays(principal.brandId, allDays);
    const today = reportingDayInTimezone(this.now(), timezone);
    const missing = allDays.filter((day) => !complete.has(day) || day === today);
    await this.rebuildDays(principal.brandId, timezone, missing);
    const [currentRows, previousRows] = await Promise.all([
      this.repository.loadRollups(principal.brandId, query.from, query.to),
      this.repository.loadRollups(principal.brandId, previous.from, previous.to),
    ]);
    const current = totals(currentRows);
    const prior = totals(previousRows);
    const metrics = (Object.keys(METRICS) as AdminAnalyticsMetricKey[]).map((key) => ({ ...METRICS[key], changePercent: percentageChange(current[key], prior[key]), key, previousValue: prior[key], value: current[key] }));
    const productViews = sum(currentRows, "views", "product");
    const funnelValues = [current.sessions, productViews, current.cart_adds, current.checkouts, current.orders];
    const funnelDefinitions = [
      ["sessions", "Sessions", METRICS.sessions.definition],
      ["product_views", "Product views", "Validated Product Viewed events."],
      ["cart_adds", "Cart additions", METRICS.cart_adds.definition],
      ["checkouts", "Checkouts", METRICS.checkouts.definition],
      ["orders", "Paid orders", METRICS.orders.definition],
    ] as const;
    return adminAnalyticsDashboardSchema.parse({
      breakdowns: { collections: breakdown(currentRows, "collection"), devices: breakdown(currentRows, "device"), products: breakdown(currentRows, "product"), sources: breakdown(currentRows, "source") },
      daily: days.map((day) => {
        const selected = currentRows.filter((row) => row.day.toISOString().slice(0, 10) === day);
        const dailyTotals = totals(selected);
        return { cartAdds: dailyTotals.cart_adds, checkouts: dailyTotals.checkouts, day, orders: dailyTotals.orders, revenuePaise: dailyTotals.revenue_paise, sessions: dailyTotals.sessions, views: dailyTotals.views };
      }),
      funnel: funnelDefinitions.map(([key, label, definition], index) => ({ count: funnelValues[index] ?? 0, definition, key, label, ratePercent: current.sessions === 0 ? 0 : Number((((funnelValues[index] ?? 0) / current.sessions) * 100).toFixed(2)) })),
      generatedAt: this.now().toISOString(),
      hasData: current.sessions > 0 || current.orders > 0,
      metrics,
      previousRange: previous,
      range: query,
      timezone,
    });
  }
}
