import { describe, expect, it } from "vitest";

import {
  adminOrderDemoActionBodySchema,
  adminOrderListQuerySchema,
  adminOrderStatusBodySchema,
} from "./admin-orders.js";

describe("admin order contracts", () => {
  it("parses paginated status filters with defaults", () => {
    expect(adminOrderListQuerySchema.parse({ orderStatus: "confirmed" })).toEqual({
      orderStatus: "confirmed", page: 1, pageSize: 20,
    });
  });

  it("rejects unknown action fields and weak operation IDs", () => {
    expect(adminOrderDemoActionBodySchema.safeParse({ operationId: "short", reason: "Valid reason", totalPaise: 1 }).success).toBe(false);
    expect(adminOrderStatusBodySchema.safeParse({ operationId: "order_op_123", reason: "Valid reason", status: "confirmed", paymentStatus: "paid" }).success).toBe(false);
  });
});
