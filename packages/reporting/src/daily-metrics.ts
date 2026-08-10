import { ANALYTICS_EVENT_NAMES, type AnalyticsEventName, type AnalyticsScalar } from "@jewellery/analytics";

export const DAILY_METRIC_KEYS = [
  "sessions", "views", "cart_adds", "checkouts", "orders", "revenue_paise", "aov_paise", "conversion_percent",
] as const;
export type DailyMetricKey = (typeof DAILY_METRIC_KEYS)[number];
export type MetricDimension = "all" | "collection" | "device" | "product" | "source";

export type ReportingEvent = Readonly<{
  anonymousId?: string;
  name: AnalyticsEventName;
  properties: Readonly<Record<string, AnalyticsScalar>>;
  sessionId?: string;
}>;

export type ReportingOrder = Readonly<{
  items: readonly Readonly<{ productId: string; productName: string; quantity: number; lineTotalPaise: number }>[];
  totalPaise: number;
}>;

export type MetricRollupValue = Readonly<{
  dimension: MetricDimension;
  dimensionValue: string;
  label: string;
  metric: DailyMetricKey;
  sampleCount: number;
  value: number;
}>;

export type DailyMetricCalculation = Readonly<{
  aovPaise: number;
  cartAdds: number;
  checkouts: number;
  conversionPercent: number;
  orders: number;
  revenuePaise: number;
  rows: readonly MetricRollupValue[];
  sessions: number;
  views: number;
}>;

function stringProperty(properties: ReportingEvent["properties"], key: string): string | undefined {
  const value = properties[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function increment(map: Map<string, number>, key: string, amount = 1): void {
  map.set(key, (map.get(key) ?? 0) + amount);
}

function dimensionRows(
  dimension: Exclude<MetricDimension, "all">,
  metric: DailyMetricKey,
  values: ReadonlyMap<string, number>,
  labels: ReadonlyMap<string, string>,
): MetricRollupValue[] {
  return [...values.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([dimensionValue, value]) => ({
    dimension,
    dimensionValue,
    label: labels.get(dimensionValue) ?? dimensionValue,
    metric,
    sampleCount: value,
    value,
  }));
}

export function calculateDailyMetrics(
  events: readonly ReportingEvent[],
  orders: readonly ReportingOrder[],
): DailyMetricCalculation {
  const sessionIds = new Set<string>();
  const productViews = new Map<string, number>();
  const productCartAdds = new Map<string, number>();
  const productOrders = new Map<string, number>();
  const productRevenue = new Map<string, number>();
  const collectionViews = new Map<string, number>();
  const sourceSessions = new Map<string, Set<string>>();
  const sourceCheckouts = new Map<string, number>();
  const sourceBySession = new Map<string, string>();
  const deviceSessions = new Map<string, Set<string>>();
  const labels = new Map<string, string>();
  let views = 0;
  let cartAdds = 0;
  let checkouts = 0;

  for (const event of events) {
    if (event.name !== ANALYTICS_EVENT_NAMES.STORE_VIEWED) continue;
    const sessionId = event.sessionId ?? event.anonymousId;
    if (sessionId !== undefined && !sourceBySession.has(sessionId)) {
      sourceBySession.set(sessionId, stringProperty(event.properties, "source") ?? "direct");
    }
  }

  for (const event of events) {
    const sessionId = event.sessionId ?? event.anonymousId;
    if (sessionId !== undefined) sessionIds.add(sessionId);
    if (event.name === ANALYTICS_EVENT_NAMES.STORE_VIEWED) {
      views += 1;
      if (sessionId !== undefined) {
        const source = stringProperty(event.properties, "source") ?? "direct";
        const device = stringProperty(event.properties, "device") ?? "unknown";
        const sourceSet = sourceSessions.get(source) ?? new Set<string>();
        sourceSet.add(sessionId);
        sourceSessions.set(source, sourceSet);
        const deviceSet = deviceSessions.get(device) ?? new Set<string>();
        deviceSet.add(sessionId);
        deviceSessions.set(device, deviceSet);
      }
    } else if (event.name === ANALYTICS_EVENT_NAMES.PRODUCT_VIEWED) {
      const productId = stringProperty(event.properties, "productId");
      if (productId !== undefined) {
        increment(productViews, productId);
        labels.set(productId, stringProperty(event.properties, "slug") ?? productId);
      }
    } else if (event.name === ANALYTICS_EVENT_NAMES.ADD_TO_CART) {
      cartAdds += 1;
      const productId = stringProperty(event.properties, "productId");
      if (productId !== undefined) increment(productCartAdds, productId);
    } else if (event.name === ANALYTICS_EVENT_NAMES.CHECKOUT_STARTED) {
      checkouts += 1;
      if (sessionId !== undefined) {
        increment(sourceCheckouts, sourceBySession.get(sessionId) ?? "direct");
      }
    } else if (event.name === ANALYTICS_EVENT_NAMES.COLLECTION_VIEWED) {
      const collectionId = stringProperty(event.properties, "collectionId");
      if (collectionId !== undefined) {
        increment(collectionViews, collectionId);
        labels.set(collectionId, stringProperty(event.properties, "slug") ?? collectionId);
      }
    }
  }

  let revenuePaise = 0;
  for (const order of orders) {
    revenuePaise += order.totalPaise;
    for (const item of order.items) {
      increment(productOrders, item.productId, item.quantity);
      increment(productRevenue, item.productId, item.lineTotalPaise);
      labels.set(item.productId, item.productName);
    }
  }
  const orderCount = orders.length;
  const sessions = sessionIds.size;
  const aovPaise = orderCount === 0 ? 0 : Math.round(revenuePaise / orderCount);
  const conversionPercent = sessions === 0 ? 0 : Number(((orderCount / sessions) * 100).toFixed(2));
  const totals: Readonly<Record<DailyMetricKey, number>> = {
    aov_paise: aovPaise,
    cart_adds: cartAdds,
    checkouts,
    conversion_percent: conversionPercent,
    orders: orderCount,
    revenue_paise: revenuePaise,
    sessions,
    views,
  };
  const rows: MetricRollupValue[] = DAILY_METRIC_KEYS.map((metric) => ({
    dimension: "all",
    dimensionValue: "all",
    label: "All traffic",
    metric,
    sampleCount: metric === "conversion_percent" ? sessions : totals[metric],
    value: totals[metric],
  }));
  rows.push(
    ...dimensionRows("product", "views", productViews, labels),
    ...dimensionRows("product", "cart_adds", productCartAdds, labels),
    ...dimensionRows("product", "orders", productOrders, labels),
    ...dimensionRows("product", "revenue_paise", productRevenue, labels),
    ...dimensionRows("collection", "views", collectionViews, labels),
    ...dimensionRows("source", "sessions", new Map([...sourceSessions].map(([key, value]) => [key, value.size])), labels),
    ...dimensionRows("source", "checkouts", sourceCheckouts, labels),
    ...dimensionRows("device", "sessions", new Map([...deviceSessions].map(([key, value]) => [key, value.size])), labels),
  );
  return { aovPaise, cartAdds, checkouts, conversionPercent, orders: orderCount, revenuePaise, rows, sessions, views };
}

export function percentageChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Number((((current - previous) / previous) * 100).toFixed(2));
}
