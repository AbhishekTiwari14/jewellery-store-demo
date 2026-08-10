import { z } from "zod";

import { productCategorySchema } from "./catalogue.js";
import { moneyPaiseSchema } from "./money.js";

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const positiveQueryInteger = (fallback: number, maximum: number) => z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().max(maximum)).default(fallback);
const optionalQueryText = z.preprocess((value) => typeof value === "string" && value.trim() === "" ? undefined : value, z.string().trim().min(1).max(120).optional());
export const DISCOUNT_TYPES = ["fixed", "percentage"] as const;
export const discountTypeSchema = z.enum(DISCOUNT_TYPES);

export const adminDiscountEntityParamsSchema = z.object({ discountId: objectId }).strict();
export type AdminDiscountEntityParams = z.infer<typeof adminDiscountEntityParamsSchema>;
export const adminDiscountListQuerySchema = z.object({
  active: z.preprocess((value) => value === "" ? undefined : value, z.enum(["true", "false"]).transform((value) => value === "true").optional()),
  page: positiveQueryInteger(1, 10_000), pageSize: positiveQueryInteger(20, 100), q: optionalQueryText,
}).strict();
export type AdminDiscountListQuery = z.infer<typeof adminDiscountListQuerySchema>;

export const adminDiscountInputSchema = z.object({
  active: z.boolean(),
  code: z.string().trim().transform((value) => value.toUpperCase()).pipe(z.string().min(3).max(32).regex(/^[A-Z0-9_-]+$/)),
  description: z.string().trim().min(3).max(500),
  discountType: discountTypeSchema,
  expiresAt: z.iso.datetime().optional(),
  fixedAmountPaise: moneyPaiseSchema.optional(),
  maximumDiscountPaise: moneyPaiseSchema.optional(),
  minimumOrderPaise: moneyPaiseSchema,
  name: z.string().trim().min(1).max(120),
  percentageBps: z.number().int().min(1).max(10_000).optional(),
  restrictions: z.object({
    categories: z.array(productCategorySchema).max(4),
    collectionIds: z.array(objectId).max(50),
    productIds: z.array(objectId).max(100),
  }).strict(),
  startsAt: z.iso.datetime().optional(),
  usageLimit: z.number().int().positive().max(1_000_000).optional(),
}).strict().superRefine((value, context) => {
  if (value.discountType === "fixed" && (value.fixedAmountPaise === undefined || value.percentageBps !== undefined || value.maximumDiscountPaise !== undefined)) context.addIssue({ code: "custom", message: "Fixed discounts require only a fixed amount.", path: ["fixedAmountPaise"] });
  if (value.discountType === "percentage" && (value.percentageBps === undefined || value.fixedAmountPaise !== undefined)) context.addIssue({ code: "custom", message: "Percentage discounts require basis points and may include a maximum discount.", path: ["percentageBps"] });
  if (value.startsAt !== undefined && value.expiresAt !== undefined && Date.parse(value.expiresAt) <= Date.parse(value.startsAt)) context.addIssue({ code: "custom", message: "Expiry must be after the start time.", path: ["expiresAt"] });
});
export type AdminDiscountInput = z.infer<typeof adminDiscountInputSchema>;

export const adminDiscountViewSchema = adminDiscountInputSchema.extend({
  claimedCount: z.number().int().nonnegative(), createdAt: z.iso.datetime(), discountId: objectId,
  redeemedCount: z.number().int().nonnegative(), updatedAt: z.iso.datetime(),
}).strict();
export type AdminDiscountView = z.infer<typeof adminDiscountViewSchema>;
export const adminDiscountListSchema = z.object({ items: z.array(adminDiscountViewSchema), pagination: z.object({ page: z.number().int().positive(), pageSize: z.number().int().positive(), totalItems: z.number().int().nonnegative(), totalPages: z.number().int().nonnegative() }).strict() }).strict();
export type AdminDiscountList = z.infer<typeof adminDiscountListSchema>;
export const adminDiscountDeleteResultSchema = z.object({ archived: z.literal(true) }).strict();
export type AdminDiscountDeleteResult = z.infer<typeof adminDiscountDeleteResultSchema>;
