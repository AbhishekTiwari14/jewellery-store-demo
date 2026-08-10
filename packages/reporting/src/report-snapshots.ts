import { reportSnapshotSchema, type AdminAnalyticsDashboard, type AdminInsight, type ReportSnapshot, type ReportType } from "@jewellery/contracts";

export type ReportPeriod = Readonly<{ from: string; to: string }>;
export type ReportInventoryInput = Readonly<{
  available: number;
  id: string;
  label: string;
  sku: string;
  threshold: number;
}>;

function parseDay(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

function formatDay(day: Date): string {
  return day.toISOString().slice(0, 10);
}

function shiftDay(day: Date, amount: number): Date {
  const shifted = new Date(day);
  shifted.setUTCDate(shifted.getUTCDate() + amount);
  return shifted;
}

export function canonicalReportPeriod(type: ReportType, anchorDate: string): ReportPeriod {
  const anchor = parseDay(anchorDate);
  if (type === "daily") return { from: anchorDate, to: anchorDate };
  if (type === "weekly") {
    const weekday = anchor.getUTCDay();
    const monday = shiftDay(anchor, weekday === 0 ? -6 : 1 - weekday);
    return { from: formatDay(monday), to: formatDay(shiftDay(monday, 6)) };
  }
  const first = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1));
  const last = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0));
  return { from: formatDay(first), to: formatDay(last) };
}

function metricValue(dashboard: AdminAnalyticsDashboard, key: AdminAnalyticsDashboard["metrics"][number]["key"]): number {
  const metric = dashboard.metrics.find((candidate) => candidate.key === key);
  if (metric === undefined) throw new Error(`Report metric ${key} is unavailable.`);
  return metric.value;
}

function executiveSummary(dashboard: AdminAnalyticsDashboard, risks: ReportSnapshot["inventoryRisks"], insights: readonly AdminInsight[]): string {
  const orders = metricValue(dashboard, "orders");
  const sessions = metricValue(dashboard, "sessions");
  const revenuePaise = metricValue(dashboard, "revenue_paise");
  const conversion = metricValue(dashboard, "conversion_percent");
  const stockText = risks.length === 0 ? "No current low-stock risks were identified." : `${risks.length} current inventory risk${risks.length === 1 ? " was" : "s were"} identified.`;
  const insightText = insights.length === 0 ? "No deterministic insight rules fired." : `${insights.length} deterministic insight${insights.length === 1 ? " was" : "s were"} captured.`;
  return `${orders} paid order${orders === 1 ? "" : "s"} generated INR ${(revenuePaise / 100).toFixed(2)} from ${sessions} consented session${sessions === 1 ? "" : "s"}, with ${conversion.toFixed(2)}% conversion. ${stockText} ${insightText}`;
}

export function buildReportSnapshot(input: Readonly<{
  dashboard: AdminAnalyticsDashboard;
  insights: readonly AdminInsight[];
  inventory: readonly ReportInventoryInput[];
}>): ReportSnapshot {
  const inventoryRisks = input.inventory
    .filter((item) => item.available <= item.threshold)
    .map((item) => ({
      available: item.available,
      id: item.id,
      label: item.label,
      lowStockThreshold: item.threshold,
      risk: item.available === 0 ? "out_of_stock" as const : "low_stock" as const,
      sku: item.sku,
    }))
    .sort((left, right) => left.available - right.available || left.sku.localeCompare(right.sku));
  const kpis = input.dashboard.metrics.map(({ definition, key, label, unit, value }) => ({ definition, key, label, unit, value }));
  const comparisons = input.dashboard.metrics.map(({ changePercent, definition, key, label, previousValue, unit, value }) => ({ changePercent, definition, key, label, previousValue, unit, value }));
  return reportSnapshotSchema.parse({
    comparisons,
    executiveSummary: executiveSummary(input.dashboard, inventoryRisks, input.insights),
    funnel: input.dashboard.funnel,
    insights: input.insights,
    inventoryRisks,
    kpis,
    previousPeriod: input.dashboard.previousRange,
    products: input.dashboard.breakdowns.products,
    sources: input.dashboard.breakdowns.sources,
    timezone: input.dashboard.timezone,
  });
}
