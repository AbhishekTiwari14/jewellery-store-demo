import { describe, expect, it } from "vitest";

import {
  adminInventoryAdjustmentBodySchema,
  adminInventoryListQuerySchema,
  adminInventoryThresholdBodySchema,
} from "./inventory.js";

describe("admin inventory contracts", () => {
  it("normalizes pagination and stock filters", () => {
    expect(
      adminInventoryListQuerySchema.parse({
        page: "2",
        pageSize: "25",
        q: "  RING-01 ",
        stockStatus: "low_stock",
      }),
    ).toEqual({
      page: 2,
      pageSize: 25,
      q: "RING-01",
      stockStatus: "low_stock",
    });
  });

  it("rejects zero adjustments and direct inventory field mutation", () => {
    expect(
      adminInventoryAdjustmentBodySchema.safeParse({
        delta: 0,
        operationId: "adjustment_operation_01",
        reason: "Verified cycle count.",
      }).success,
    ).toBe(false);
    expect(
      adminInventoryAdjustmentBodySchema.safeParse({
        delta: 5,
        onHand: 500,
        operationId: "adjustment_operation_02",
        reason: "Verified delivery count.",
      }).success,
    ).toBe(false);
  });

  it("accepts only a threshold, operation ID and reason for threshold changes", () => {
    expect(
      adminInventoryThresholdBodySchema.parse({
        lowStockThreshold: 4,
        operationId: "threshold_operation_01",
        reason: "Raise reorder point for festive demand.",
      }),
    ).toEqual({
      lowStockThreshold: 4,
      operationId: "threshold_operation_01",
      reason: "Raise reorder point for festive demand.",
    });
    expect(
      adminInventoryThresholdBodySchema.safeParse({
        lowStockThreshold: 4,
        operationId: "threshold_operation_02",
        reason: "Verified reorder point.",
        reserved: 0,
      }).success,
    ).toBe(false);
  });
});
