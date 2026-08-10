import { z } from "zod";

import {
  fulfilmentStatusSchema,
  orderStatusSchema,
  paymentStatusSchema,
} from "./statuses.js";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Expected a MongoDB object identifier.");
const operationIdSchema = z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9_-]+$/);
const optionalText = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().trim().min(1).max(120).optional(),
);
const positiveQueryInteger = (fallback: number, maximum: number) => z.string()
  .regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().max(maximum)).default(fallback);

export const adminOrderEntityParamsSchema = z.object({ orderId: objectIdSchema }).strict();
export type AdminOrderEntityParams = z.infer<typeof adminOrderEntityParamsSchema>;

export const adminOrderListQuerySchema = z.object({
  fulfilmentStatus: z.preprocess((value) => value === "" ? undefined : value, fulfilmentStatusSchema.optional()),
  orderStatus: z.preprocess((value) => value === "" ? undefined : value, orderStatusSchema.optional()),
  page: positiveQueryInteger(1, 10_000),
  pageSize: positiveQueryInteger(20, 100),
  paymentStatus: z.preprocess((value) => value === "" ? undefined : value, paymentStatusSchema.optional()),
  q: optionalText,
}).strict();
export type AdminOrderListQuery = z.infer<typeof adminOrderListQuerySchema>;

export const adminOrderExportQuerySchema = adminOrderListQuerySchema.omit({ page: true, pageSize: true }).strict();
export type AdminOrderExportQuery = z.infer<typeof adminOrderExportQuerySchema>;

export const adminOrderNoteBodySchema = z.object({
  note: z.string().trim().min(3).max(2_000),
  operationId: operationIdSchema,
}).strict();
export type AdminOrderNoteBody = z.infer<typeof adminOrderNoteBodySchema>;

export const adminOrderStatusBodySchema = z.object({
  operationId: operationIdSchema,
  reason: z.string().trim().min(3).max(500),
  status: orderStatusSchema,
}).strict();
export type AdminOrderStatusBody = z.infer<typeof adminOrderStatusBodySchema>;

export const adminOrderFulfilmentBodySchema = z.object({
  operationId: operationIdSchema,
  reason: z.string().trim().min(3).max(500),
  status: fulfilmentStatusSchema,
}).strict();
export type AdminOrderFulfilmentBody = z.infer<typeof adminOrderFulfilmentBodySchema>;

export const adminOrderDemoActionBodySchema = z.object({
  operationId: operationIdSchema,
  reason: z.string().trim().min(3).max(500),
}).strict();
export type AdminOrderDemoActionBody = z.infer<typeof adminOrderDemoActionBodySchema>;

const moneySchema = z.number().int().nonnegative();
const nullableText = z.string().nullable();

export const adminOrderSummarySchema = z.object({
  createdAt: z.iso.datetime(),
  customerEmail: z.email(),
  customerName: z.string().min(1),
  fulfilmentStatus: fulfilmentStatusSchema,
  itemCount: z.number().int().positive(),
  orderId: objectIdSchema,
  orderNumber: z.string().min(1),
  orderStatus: orderStatusSchema,
  paymentStatus: paymentStatusSchema,
  totalPaise: moneySchema,
}).strict();
export type AdminOrderSummary = z.infer<typeof adminOrderSummarySchema>;

export const adminOrderListSchema = z.object({
  items: z.array(adminOrderSummarySchema),
  pagination: z.object({
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    totalItems: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
  }).strict(),
}).strict();
export type AdminOrderList = z.infer<typeof adminOrderListSchema>;

export const ADMIN_ORDER_EVENT_TYPES = [
  "internal_note", "order_status_changed", "fulfilment_status_changed",
  "demo_cancelled", "demo_refunded",
] as const;
export const adminOrderEventTypeSchema = z.enum(ADMIN_ORDER_EVENT_TYPES);
export type AdminOrderEventType = z.infer<typeof adminOrderEventTypeSchema>;

export const adminOrderTimelineEventSchema = z.object({
  actorEmail: z.email().nullable(),
  actorName: z.string().min(1).nullable(),
  eventId: z.string().min(1),
  eventType: z.enum([...ADMIN_ORDER_EVENT_TYPES, "order_created", "payment_recorded"]),
  fromStatus: nullableText,
  message: z.string().min(1),
  occurredAt: z.iso.datetime(),
  toStatus: nullableText,
}).strict();
export type AdminOrderTimelineEvent = z.infer<typeof adminOrderTimelineEventSchema>;

export const adminOrderItemSchema = z.object({
  imageUrl: z.url().nullable(),
  inventoryItemId: objectIdSchema,
  lineTotalPaise: moneySchema,
  productName: z.string().min(1),
  quantity: z.number().int().positive(),
  sku: z.string().min(1),
  unitPricePaise: moneySchema,
  variantTitle: z.string().min(1),
}).strict();
export type AdminOrderItem = z.infer<typeof adminOrderItemSchema>;

export const adminOrderDetailSchema = adminOrderSummarySchema.extend({
  actions: z.object({
    fulfilmentTransitions: z.array(fulfilmentStatusSchema),
    orderTransitions: z.array(orderStatusSchema),
  }).strict(),
  cancelledAt: z.iso.datetime().nullable(),
  currency: z.literal("INR"),
  customer: z.object({ email: z.email(), name: z.string().min(1), phone: z.string().min(1) }).strict(),
  discountCode: nullableText,
  discountPaise: moneySchema,
  items: z.array(adminOrderItemSchema).min(1),
  paymentProvider: nullableText,
  paymentReference: nullableText,
  placedAt: z.iso.datetime().nullable(),
  refundedAt: z.iso.datetime().nullable(),
  shippingAddress: z.object({
    city: z.string().min(1), countryCode: z.string().min(2), line1: z.string().min(1),
    line2: nullableText, postalCode: z.string().min(1), recipientName: z.string().min(1), state: z.string().min(1),
  }).strict(),
  shippingPaise: moneySchema,
  subtotalPaise: moneySchema,
  taxPaise: moneySchema,
  timeline: z.array(adminOrderTimelineEventSchema),
}).strict();
export type AdminOrderDetail = z.infer<typeof adminOrderDetailSchema>;

export const adminOrderMutationResultSchema = z.object({ changed: z.boolean(), order: adminOrderDetailSchema }).strict();
export type AdminOrderMutationResult = z.infer<typeof adminOrderMutationResultSchema>;
