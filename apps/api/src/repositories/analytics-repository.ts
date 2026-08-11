import type { AnalyticsProperties, AnalyticsScalar, AnalyticsEventName } from "@jewellery/analytics";
import { Types } from "mongoose";

import { AnalyticsEventModel } from "../models/index.js";

export type AnalyticsEventSource = "client" | "server";
export type AnalyticsEventCreateInput = Readonly<{
  anonymousId?: string;
  brandId: string;
  eventId: string;
  name: AnalyticsEventName;
  occurredAt: Date;
  properties: AnalyticsProperties;
  sessionId?: string;
  source: AnalyticsEventSource;
  sourceKey: string;
}>;

export interface AnalyticsRepositoryPort {
  createEvent(input: AnalyticsEventCreateInput): Promise<boolean>;
}

export function analyticsPropertyDocuments(properties: AnalyticsProperties) {
  return Object.entries(properties).map(([key, value]) => {
    if (value === null) return { key, valueType: "null" as const };
    if (typeof value === "boolean") {
      return { booleanValue: value, key, valueType: "boolean" as const };
    }
    if (typeof value === "number") {
      return { key, numberValue: value, valueType: "number" as const };
    }
    return { key, stringValue: value, valueType: "string" as const };
  });
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11_000
  );
}

export function safeAnalyticsProperties(input: object): AnalyticsProperties {
  const output: Record<string, AnalyticsScalar> = {};
  for (const [key, value] of Object.entries(input)) {
    if (
      value === null ||
      typeof value === "boolean" ||
      typeof value === "number" ||
      typeof value === "string"
    ) {
      output[key] = value;
    }
  }
  return output;
}

export class AnalyticsRepository implements AnalyticsRepositoryPort {
  public async createEvent(input: AnalyticsEventCreateInput): Promise<boolean> {
    try {
      await AnalyticsEventModel.create({
        ...(input.anonymousId === undefined
          ? {}
          : { anonymousId: input.anonymousId }),
        brandId: new Types.ObjectId(input.brandId),
        eventId: input.eventId,
        name: input.name,
        occurredAt: input.occurredAt,
        properties: analyticsPropertyDocuments(input.properties),
        ...(input.sessionId === undefined ? {} : { sessionId: input.sessionId }),
        source: input.source,
        sourceKey: input.sourceKey,
      });
      return true;
    } catch (error: unknown) {
      if (isDuplicateKeyError(error)) return false;
      throw error;
    }
  }
}
