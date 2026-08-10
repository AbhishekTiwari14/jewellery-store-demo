import { z } from "zod";

import { moneyPaiseSchema } from "./money.js";
import {
  fulfilmentStatusSchema,
  orderStatusSchema,
  paymentStatusSchema,
} from "./statuses.js";

const nonNegativeIntegerSchema = z.number().int().nonnegative();

export const adminOverviewForbiddenSectionSchema = z
  .object({ access: z.literal("forbidden") })
  .strict();

export const adminRecentOrderSchema = z
  .object({
    createdAt: z.iso.datetime(),
    customerName: z.string().min(1),
    fulfilmentStatus: fulfilmentStatusSchema,
    itemCount: nonNegativeIntegerSchema,
    orderNumber: z.string().min(1),
    paymentStatus: paymentStatusSchema,
    status: orderStatusSchema,
    totalPaise: moneyPaiseSchema,
  })
  .strict();

export const adminOrderOverviewSchema = z
  .object({
    access: z.literal("granted"),
    awaitingFulfilment: nonNegativeIntegerSchema,
    paidOrderValuePaise: moneyPaiseSchema,
    paymentAttention: nonNegativeIntegerSchema,
    recentOrders: z.array(adminRecentOrderSchema).max(8),
    totalOrders: nonNegativeIntegerSchema,
  })
  .strict();

export const adminInventoryAlertSchema = z
  .object({
    available: nonNegativeIntegerSchema,
    inventoryItemId: z.string().min(1),
    lowStockThreshold: nonNegativeIntegerSchema,
    onHand: nonNegativeIntegerSchema,
    productName: z.string().min(1).nullable(),
    reserved: nonNegativeIntegerSchema,
    sku: z.string().min(1),
    variantTitle: z.string().min(1).nullable(),
  })
  .strict();

export const adminInventoryOverviewSchema = z
  .object({
    access: z.literal("granted"),
    alerts: z.array(adminInventoryAlertSchema).max(8),
    availableUnits: nonNegativeIntegerSchema,
    lowStockItems: nonNegativeIntegerSchema,
    outOfStockItems: nonNegativeIntegerSchema,
    reservedUnits: nonNegativeIntegerSchema,
    totalItems: nonNegativeIntegerSchema,
  })
  .strict();

export const ADMIN_PLANNED_ANALYTICS_METRICS = [
  "product_engagement",
  "returning_customer_rate",
  "storefront_conversion",
] as const;
export const adminPlannedAnalyticsMetricSchema = z.enum(
  ADMIN_PLANNED_ANALYTICS_METRICS,
);
export type AdminPlannedAnalyticsMetric = z.infer<
  typeof adminPlannedAnalyticsMetricSchema
>;

export const adminOverviewSchema = z
  .object({
    analytics: z
      .object({
        metrics: z.array(adminPlannedAnalyticsMetricSchema),
        status: z.literal("planned"),
      })
      .strict(),
    generatedAt: z.iso.datetime(),
    inventory: z.union([
      adminInventoryOverviewSchema,
      adminOverviewForbiddenSectionSchema,
    ]),
    orders: z.union([
      adminOrderOverviewSchema,
      adminOverviewForbiddenSectionSchema,
    ]),
  })
  .strict();

export type AdminRecentOrder = z.infer<typeof adminRecentOrderSchema>;
export type AdminOrderOverview = z.infer<typeof adminOrderOverviewSchema>;
export type AdminInventoryAlert = z.infer<typeof adminInventoryAlertSchema>;
export type AdminInventoryOverview = z.infer<
  typeof adminInventoryOverviewSchema
>;
export type AdminOverview = z.infer<typeof adminOverviewSchema>;
