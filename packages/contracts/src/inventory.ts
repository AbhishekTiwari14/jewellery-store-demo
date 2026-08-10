import { z } from "zod";

export const INVENTORY_RESERVATION_STATUSES = [
  "active",
  "released",
  "committed",
] as const;
export const inventoryReservationStatusSchema = z.enum(
  INVENTORY_RESERVATION_STATUSES,
);
export type InventoryReservationStatus = z.infer<
  typeof inventoryReservationStatusSchema
>;

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Expected a MongoDB object identifier.");
const operationKeySchema = z
  .string()
  .trim()
  .min(8)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/, "Expected an opaque URL-safe operation key.");
const referenceIdSchema = z.string().trim().min(1).max(128);
const inventoryQuantitySchema = z.number().int().positive().max(1_000_000);
const inventoryBalanceSchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const positiveQueryInteger = (defaultValue: number, maximum: number) =>
  z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().positive().max(maximum))
    .default(defaultValue);
const optionalQueryText = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(1).max(120).optional(),
);

export const INVENTORY_MOVEMENT_TYPES = [
  "purchase",
  "sale",
  "reservation",
  "reservation_released",
  "return",
  "damage",
  "manual_adjustment",
  "threshold_change",
] as const;
export const inventoryMovementTypeSchema = z.enum(INVENTORY_MOVEMENT_TYPES);
export type InventoryMovementType = z.infer<typeof inventoryMovementTypeSchema>;

export const inventoryReserveInputSchema = z
  .object({
    brandId: objectIdSchema,
    expiresAt: z.date(),
    inventoryItemId: objectIdSchema,
    quantity: inventoryQuantitySchema,
    referenceId: referenceIdSchema,
    referenceType: z.enum(["checkout", "order"]),
    reservationId: operationKeySchema,
  })
  .strict();
export type InventoryReserveInput = z.infer<
  typeof inventoryReserveInputSchema
>;

export const inventoryReleaseInputSchema = z
  .object({
    brandId: objectIdSchema,
    reservationId: operationKeySchema,
  })
  .strict();
export type InventoryReleaseInput = z.infer<
  typeof inventoryReleaseInputSchema
>;

export const inventoryCommitSaleInputSchema = inventoryReleaseInputSchema
  .extend({ orderId: referenceIdSchema })
  .strict();
export type InventoryCommitSaleInput = z.infer<
  typeof inventoryCommitSaleInputSchema
>;

export const inventoryReturnStockInputSchema = z
  .object({
    brandId: objectIdSchema,
    inventoryItemId: objectIdSchema,
    operationId: operationKeySchema,
    orderId: referenceIdSchema,
    quantity: inventoryQuantitySchema,
  })
  .strict();
export type InventoryReturnStockInput = z.infer<
  typeof inventoryReturnStockInputSchema
>;

export const inventoryManualAdjustInputSchema = z
  .object({
    actorAdminUserId: objectIdSchema.optional(),
    brandId: objectIdSchema,
    delta: z.number().int().min(-1_000_000).max(1_000_000).refine(
      (value) => value !== 0,
      "Manual adjustment delta must not be zero.",
    ),
    inventoryItemId: objectIdSchema,
    note: z.string().trim().min(3).max(500),
    operationId: operationKeySchema,
  })
  .strict();
export type InventoryManualAdjustInput = z.infer<
  typeof inventoryManualAdjustInputSchema
>;

export const releaseExpiredReservationsBodySchema = z
  .object({ limit: z.number().int().positive().max(500).default(100) })
  .strict();
export type ReleaseExpiredReservationsBody = z.infer<
  typeof releaseExpiredReservationsBodySchema
>;

export const releaseExpiredReservationsResultSchema = z
  .object({
    alreadyProcessedCount: z.number().int().nonnegative(),
    releasedCount: z.number().int().nonnegative(),
    scannedCount: z.number().int().nonnegative(),
  })
  .strict();
export type ReleaseExpiredReservationsResult = z.infer<
  typeof releaseExpiredReservationsResultSchema
>;

export const ADMIN_INVENTORY_STOCK_STATUSES = [
  "in_stock",
  "low_stock",
  "out_of_stock",
] as const;
export const adminInventoryStockStatusSchema = z.enum(
  ADMIN_INVENTORY_STOCK_STATUSES,
);
export type AdminInventoryStockStatus = z.infer<
  typeof adminInventoryStockStatusSchema
>;

export const adminInventoryEntityParamsSchema = z
  .object({ inventoryItemId: objectIdSchema })
  .strict();
export type AdminInventoryEntityParams = z.infer<
  typeof adminInventoryEntityParamsSchema
>;

export const adminInventoryListQuerySchema = z
  .object({
    page: positiveQueryInteger(1, 10_000),
    pageSize: positiveQueryInteger(20, 100),
    q: optionalQueryText,
    stockStatus: z.preprocess(
      (value) => (value === "" ? undefined : value),
      adminInventoryStockStatusSchema.optional(),
    ),
  })
  .strict();
export type AdminInventoryListQuery = z.infer<
  typeof adminInventoryListQuerySchema
>;

export const adminInventoryExportQuerySchema = adminInventoryListQuerySchema
  .omit({ page: true, pageSize: true })
  .strict();
export type AdminInventoryExportQuery = z.infer<
  typeof adminInventoryExportQuerySchema
>;

export const adminInventoryMovementListQuerySchema = z
  .object({
    page: positiveQueryInteger(1, 10_000),
    pageSize: positiveQueryInteger(20, 100),
    type: z.preprocess(
      (value) => (value === "" ? undefined : value),
      inventoryMovementTypeSchema.optional(),
    ),
  })
  .strict();
export type AdminInventoryMovementListQuery = z.infer<
  typeof adminInventoryMovementListQuerySchema
>;

export const adminInventoryAdjustmentBodySchema = z
  .object({
    delta: z
      .number()
      .int()
      .min(-1_000_000)
      .max(1_000_000)
      .refine((value) => value !== 0, "Adjustment delta must not be zero."),
    operationId: operationKeySchema,
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export type AdminInventoryAdjustmentBody = z.infer<
  typeof adminInventoryAdjustmentBodySchema
>;

export const adminInventoryThresholdBodySchema = z
  .object({
    lowStockThreshold: z.number().int().nonnegative().max(1_000_000),
    operationId: operationKeySchema,
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export type AdminInventoryThresholdBody = z.infer<
  typeof adminInventoryThresholdBodySchema
>;

export const inventorySetThresholdInputSchema = adminInventoryThresholdBodySchema
  .extend({
    actorAdminUserId: objectIdSchema,
    brandId: objectIdSchema,
    inventoryItemId: objectIdSchema,
  })
  .strict();
export type InventorySetThresholdInput = z.infer<
  typeof inventorySetThresholdInputSchema
>;

export const adminInventoryItemSchema = z
  .object({
    available: inventoryBalanceSchema,
    inventoryItemId: objectIdSchema,
    lowStockThreshold: inventoryBalanceSchema,
    onHand: inventoryBalanceSchema,
    productName: z.string().min(1).nullable(),
    productSlug: z.string().min(1).nullable(),
    reserved: inventoryBalanceSchema,
    sku: z.string().min(1),
    stockStatus: adminInventoryStockStatusSchema,
    updatedAt: z.iso.datetime(),
    variantTitle: z.string().min(1).nullable(),
  })
  .strict();
export type AdminInventoryItem = z.infer<typeof adminInventoryItemSchema>;

const adminInventoryPaginationSchema = z
  .object({
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    totalItems: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
  })
  .strict();

export const adminInventoryListSchema = z
  .object({
    items: z.array(adminInventoryItemSchema),
    pagination: adminInventoryPaginationSchema,
  })
  .strict();
export type AdminInventoryList = z.infer<typeof adminInventoryListSchema>;

export const adminInventoryMovementSchema = z
  .object({
    actorEmail: z.email().nullable(),
    actorName: z.string().min(1).nullable(),
    lowStockThresholdAfter: inventoryBalanceSchema.nullable(),
    movementId: objectIdSchema,
    occurredAt: z.iso.datetime(),
    onHandAfter: inventoryBalanceSchema,
    onHandDelta: z.number().int(),
    reason: z.string().min(1).nullable(),
    referenceId: z.string().min(1).nullable(),
    referenceType: z.string().min(1).nullable(),
    reservedAfter: inventoryBalanceSchema,
    reservedDelta: z.number().int(),
    type: inventoryMovementTypeSchema,
  })
  .strict();
export type AdminInventoryMovement = z.infer<
  typeof adminInventoryMovementSchema
>;

export const adminInventoryMovementListSchema = z
  .object({
    items: z.array(adminInventoryMovementSchema),
    pagination: adminInventoryPaginationSchema,
  })
  .strict();
export type AdminInventoryMovementList = z.infer<
  typeof adminInventoryMovementListSchema
>;

export const adminInventoryMutationResultSchema = z
  .object({ changed: z.boolean(), item: adminInventoryItemSchema })
  .strict();
export type AdminInventoryMutationResult = z.infer<
  typeof adminInventoryMutationResultSchema
>;
