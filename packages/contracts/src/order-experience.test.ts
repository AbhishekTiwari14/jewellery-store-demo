import { describe, expect, it } from "vitest";

import {
  orderConfirmationBodySchema,
  publicOrderTrackingBodySchema,
} from "./order-experience.js";

describe("order experience contracts", () => {
  it("accepts opaque confirmation tokens", () => {
    expect(
      orderConfirmationBodySchema.parse({ token: "a".repeat(43) }),
    ).toEqual({ token: "a".repeat(43) });
  });

  it("requires exactly one normalized tracking verifier", () => {
    expect(
      publicOrderTrackingBodySchema.parse({
        email: "CUSTOMER@EXAMPLE.TEST",
        orderNumber: "ord-2026-abcdef1234",
      }),
    ).toEqual({
      email: "customer@example.test",
      orderNumber: "ORD-2026-ABCDEF1234",
    });
    expect(
      publicOrderTrackingBodySchema.safeParse({
        email: "customer@example.test",
        orderNumber: "ORD-2026-ABCDEF1234",
        phone: "+919876543210",
      }).success,
    ).toBe(false);
  });
});
