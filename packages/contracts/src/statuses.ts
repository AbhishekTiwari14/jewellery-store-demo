import { z } from "zod";

export const PRODUCT_STATUSES = ["draft", "published", "archived"] as const;
export const productStatusSchema = z.enum(PRODUCT_STATUSES);
export type ProductStatus = z.infer<typeof productStatusSchema>;

export const ORDER_STATUSES = [
  "draft",
  "payment_pending",
  "confirmed",
  "cancelled",
  "return_requested",
  "returned",
  "refunded",
] as const;
export const orderStatusSchema = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof orderStatusSchema>;

export const PAYMENT_STATUSES = [
  "pending",
  "authorized",
  "paid",
  "failed",
  "cancelled",
  "partially_refunded",
  "refunded",
] as const;
export const paymentStatusSchema = z.enum(PAYMENT_STATUSES);
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

export const FULFILMENT_STATUSES = [
  "unfulfilled",
  "processing",
  "packed",
  "shipped",
  "delivered",
  "returned",
] as const;
export const fulfilmentStatusSchema = z.enum(FULFILMENT_STATUSES);
export type FulfilmentStatus = z.infer<typeof fulfilmentStatusSchema>;

export const REPORT_TYPES = ["daily", "weekly", "monthly"] as const;
export const reportTypeSchema = z.enum(REPORT_TYPES);
export type ReportType = z.infer<typeof reportTypeSchema>;

export const ADMIN_ROLES = ["owner", "manager", "fulfilment", "marketing", "viewer"] as const;
export const adminRoleSchema = z.enum(ADMIN_ROLES);
export type AdminRole = z.infer<typeof adminRoleSchema>;
