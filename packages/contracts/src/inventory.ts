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
