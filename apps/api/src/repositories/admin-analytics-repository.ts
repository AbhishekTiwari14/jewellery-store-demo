import type { AnalyticsEventName, AnalyticsProperties, AnalyticsScalar } from "@jewellery/analytics";
import type { DailyMetricKey, MetricDimension, MetricRollupValue, ReportingEvent, ReportingOrder } from "@jewellery/reporting";
import mongoose, { Types } from "mongoose";

import { AnalyticsEventModel, BrandModel, MetricRollupModel, OrderModel } from "../models/index.js";

type PropertyLean = Readonly<{ booleanValue?: boolean | null; key: string; numberValue?: number | null; stringValue?: string | null; valueType: "boolean" | "null" | "number" | "string" }>;
type EventLean = Readonly<{ anonymousId?: string | null; name: AnalyticsEventName; properties: readonly PropertyLean[]; sessionId?: string | null }>;
type OrderLean = Readonly<{ items: readonly Readonly<{ lineTotalPaise: number; productId: Types.ObjectId; productName: string; quantity: number }>[]; totalPaise: number }>;
export type StoredRollup = Readonly<{ day: Date; dimension: MetricDimension; dimensionValue: string; label: string; metric: DailyMetricKey; value: number }>;

export interface AdminAnalyticsRepositoryPort {
  getBrandTimezone(brandId: string): Promise<string | null>;
  loadInputs(brandId: string, start: Date, end: Date): Promise<Readonly<{ events: readonly ReportingEvent[]; orders: readonly ReportingOrder[] }>>;
  completedDays(brandId: string, days: readonly string[]): Promise<ReadonlySet<string>>;
  replaceDay(brandId: string, day: string, rows: readonly MetricRollupValue[]): Promise<void>;
  loadRollups(brandId: string, from: string, to: string): Promise<readonly StoredRollup[]>;
}

function propertiesFromDocuments(properties: readonly PropertyLean[]): AnalyticsProperties {
  const result: Record<string, AnalyticsScalar> = {};
  for (const property of properties) {
    if (property.valueType === "null") result[property.key] = null;
    else if (property.valueType === "boolean" && typeof property.booleanValue === "boolean") result[property.key] = property.booleanValue;
    else if (property.valueType === "number" && typeof property.numberValue === "number") result[property.key] = property.numberValue;
    else if (property.valueType === "string" && typeof property.stringValue === "string") result[property.key] = property.stringValue;
  }
  return result;
}

function dayDate(day: string): Date { return new Date(`${day}T00:00:00.000Z`); }
function dimensionKey(row: MetricRollupValue): string { return row.dimension === "all" ? "all" : `${row.dimension}:${row.dimensionValue}`; }

export class AdminAnalyticsRepository implements AdminAnalyticsRepositoryPort {
  public async getBrandTimezone(brandId: string): Promise<string | null> {
    const brand = await BrandModel.findOne({ _id: new Types.ObjectId(brandId), deletedAt: null }).select("timezone").lean<{ timezone: string }>().exec();
    return brand?.timezone ?? null;
  }

  public async loadInputs(brandId: string, start: Date, end: Date) {
    const objectId = new Types.ObjectId(brandId);
    const [events, orders] = await Promise.all([
      AnalyticsEventModel.find({ brandId: objectId, occurredAt: mongoose.trusted({ $gte: start, $lt: end }) })
        .select("anonymousId name properties sessionId").lean<EventLean[]>().exec(),
      OrderModel.find({ brandId: objectId, paymentStatus: "paid", placedAt: mongoose.trusted({ $gte: start, $lt: end }) })
        .select("items.lineTotalPaise items.productId items.productName items.quantity totalPaise").lean<OrderLean[]>().exec(),
    ]);
    return {
      events: events.map((event) => ({
        ...(event.anonymousId == null ? {} : { anonymousId: event.anonymousId }),
        name: event.name,
        properties: propertiesFromDocuments(event.properties),
        ...(event.sessionId == null ? {} : { sessionId: event.sessionId }),
      })),
      orders: orders.map((order) => ({
        items: order.items.map((item) => ({ ...item, productId: item.productId.toString() })),
        totalPaise: order.totalPaise,
      })),
    };
  }

  public async completedDays(brandId: string, days: readonly string[]): Promise<ReadonlySet<string>> {
    const records = await MetricRollupModel.find({ brandId: new Types.ObjectId(brandId), day: mongoose.trusted({ $in: days.map(dayDate) }), metricKey: "rollup_complete" })
      .select("day").lean<readonly { day: Date }[]>().exec();
    return new Set(records.map((record) => record.day.toISOString().slice(0, 10)));
  }

  public async replaceDay(brandId: string, day: string, rows: readonly MetricRollupValue[]): Promise<void> {
    const objectId = new Types.ObjectId(brandId);
    const date = dayDate(day);
    await MetricRollupModel.deleteMany({ brandId: objectId, day: date }).exec();
    await MetricRollupModel.insertMany([
      ...rows.map((row) => ({
        brandId: objectId,
        day: date,
        dimensionKey: dimensionKey(row),
        dimensions: row.dimension === "all" ? [] : [{ key: row.dimension, value: row.dimensionValue }, { key: "label", value: row.label }],
        metricKey: row.metric,
        sampleCount: row.sampleCount,
        value: row.value,
      })),
      { brandId: objectId, day: date, dimensionKey: "all", dimensions: [], metricKey: "rollup_complete", sampleCount: rows.length, value: 1 },
    ]);
  }

  public async loadRollups(brandId: string, from: string, to: string): Promise<readonly StoredRollup[]> {
    const records = await MetricRollupModel.find({
      brandId: new Types.ObjectId(brandId),
      day: mongoose.trusted({ $gte: dayDate(from), $lte: dayDate(to) }),
      metricKey: mongoose.trusted({ $ne: "rollup_complete" }),
    }).select("day dimensionKey dimensions metricKey value").lean<readonly Readonly<{ day: Date; dimensionKey: string; dimensions: readonly Readonly<{ key: string; value: string }>[]; metricKey: DailyMetricKey; value: number }>[]>().exec();
    return records.map((record) => {
      const dimensionDocument = record.dimensions.find((entry) => entry.key !== "label");
      return {
        day: record.day,
        dimension: (dimensionDocument?.key ?? "all") as MetricDimension,
        dimensionValue: dimensionDocument?.value ?? "all",
        label: record.dimensions.find((entry) => entry.key === "label")?.value ?? "All traffic",
        metric: record.metricKey,
        value: record.value,
      };
    });
  }
}
