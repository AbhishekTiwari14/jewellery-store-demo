import { describe, expect, it } from "vitest";

import { formatInr, moneyPaiseSchema } from "./money.js";

describe("moneyPaiseSchema", () => {
  it("accepts safe non-negative integer paise", () => {
    expect(moneyPaiseSchema.parse(129_900)).toBe(129_900);
  });

  it.each([-1, 10.5, Number.MAX_SAFE_INTEGER + 1])(
    "rejects an invalid persisted value: %s",
    (value) => {
      expect(moneyPaiseSchema.safeParse(value).success).toBe(false);
    },
  );
});

describe("formatInr", () => {
  it("formats paise as INR at the UI boundary", () => {
    const paise = moneyPaiseSchema.parse(123_456);

    expect(formatInr(paise)).toBe("₹1,234.56");
  });

  it("preserves two decimal places for whole rupees", () => {
    const paise = moneyPaiseSchema.parse(50_000);

    expect(formatInr(paise)).toBe("₹500.00");
  });
});
