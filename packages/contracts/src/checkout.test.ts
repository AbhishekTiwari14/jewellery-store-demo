import { describe, expect, it } from "vitest";

import {
  anonymousCartIdSchema,
  guestCheckoutBodySchema,
} from "./checkout.js";

const validCheckout = {
  address: {
    city: "Mumbai",
    countryCode: "IN" as const,
    line1: "14 Demo Avenue",
    postalCode: "400001",
    recipientName: "Demo Customer",
    state: "Maharashtra",
  },
  contact: {
    email: "DEMO.CUSTOMER@EXAMPLE.TEST",
    name: "Demo Customer",
    phone: "+919876543210",
  },
  demoPaymentOutcome: "success" as const,
  idempotencyKey: "checkout_operation_0001",
};

describe("guest checkout contracts", () => {
  it("normalizes contact email and discount code", () => {
    expect(
      guestCheckoutBodySchema.parse({
        ...validCheckout,
        discountCode: " demo10 ",
      }),
    ).toMatchObject({
      contact: { email: "demo.customer@example.test" },
      discountCode: "DEMO10",
    });
  });

  it("rejects invalid addresses, outcomes and extra commerce fields", () => {
    expect(() =>
      guestCheckoutBodySchema.parse({
        ...validCheckout,
        address: { ...validCheckout.address, postalCode: "000000" },
      }),
    ).toThrow();
    expect(() =>
      guestCheckoutBodySchema.parse({
        ...validCheckout,
        demoPaymentOutcome: "paid",
      }),
    ).toThrow();
    expect(() =>
      guestCheckoutBodySchema.parse({ ...validCheckout, totalPaise: 1 }),
    ).toThrow();
  });

  it("validates the anonymous cart identifier independently", () => {
    expect(
      anonymousCartIdSchema.safeParse("a".repeat(32)).success,
    ).toBe(true);
    expect(anonymousCartIdSchema.safeParse("guessable").success).toBe(false);
  });
});
