import { describe, expect, it } from "vitest";

import {
  inventoryManualAdjustInputSchema,
  inventoryReserveInputSchema,
  releaseExpiredReservationsBodySchema,
} from "./inventory.js";

const objectId = "65a000000000000000000001";

describe("inventory contracts", () => {
  it("accepts a strict expiring reservation input", () => {
    expect(
      inventoryReserveInputSchema.parse({
        brandId: objectId,
        expiresAt: new Date("2026-08-10T00:00:00.000Z"),
        inventoryItemId: objectId,
        quantity: 1,
        referenceId: "checkout-0001",
        referenceType: "checkout",
        reservationId: "reserve_opaque_0001",
      }),
    ).toMatchObject({ quantity: 1, referenceType: "checkout" });
  });

  it("rejects zero manual adjustments and unknown commerce fields", () => {
    expect(
      inventoryManualAdjustInputSchema.safeParse({
        brandId: objectId,
        delta: 0,
        inventoryItemId: objectId,
        note: "No change",
        operationId: "manual_opaque_0001",
      }).success,
    ).toBe(false);
    expect(
      inventoryReserveInputSchema.safeParse({
        brandId: objectId,
        expiresAt: new Date("2026-08-10T00:00:00.000Z"),
        inventoryItemId: objectId,
        pricePaise: 1,
        quantity: 1,
        referenceId: "checkout-0001",
        referenceType: "checkout",
        reservationId: "reserve_opaque_0001",
      }).success,
    ).toBe(false);
  });

  it("defaults and caps the cleanup batch size", () => {
    expect(releaseExpiredReservationsBodySchema.parse({})).toEqual({
      limit: 100,
    });
    expect(
      releaseExpiredReservationsBodySchema.safeParse({ limit: 501 }).success,
    ).toBe(false);
  });
});
