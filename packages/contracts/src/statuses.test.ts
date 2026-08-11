import { describe, expect, it } from "vitest";

import {
  adminRoleSchema,
  fulfilmentStatusSchema,
  orderStatusSchema,
  paymentStatusSchema,
  productStatusSchema,
  reportTypeSchema,
} from "./statuses.js";

describe("shared status schemas", () => {
  it("parses supported values", () => {
    expect(productStatusSchema.parse("published")).toBe("published");
    expect(orderStatusSchema.parse("payment_pending")).toBe("payment_pending");
    expect(paymentStatusSchema.parse("partially_refunded")).toBe("partially_refunded");
    expect(fulfilmentStatusSchema.parse("shipped")).toBe("shipped");
    expect(reportTypeSchema.parse("weekly")).toBe("weekly");
    expect(adminRoleSchema.parse("owner")).toBe("owner");
    expect(adminRoleSchema.parse("fulfilment")).toBe("fulfilment");
    expect(adminRoleSchema.parse("viewer")).toBe("viewer");
  });

  it("rejects values outside the shared enums", () => {
    expect(productStatusSchema.safeParse("active").success).toBe(false);
    expect(paymentStatusSchema.safeParse("complete").success).toBe(false);
    expect(adminRoleSchema.safeParse("superuser").success).toBe(false);
  });
});
