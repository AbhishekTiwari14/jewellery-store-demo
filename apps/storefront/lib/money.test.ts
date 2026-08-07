import { describe, expect, it } from "vitest";

import { formatMoneyPaise } from "./money";

describe("formatMoneyPaise", () => {
  it("formats integer paise without changing the stored value", () => {
    expect(formatMoneyPaise(3_850_000, "INR", "en-IN")).toBe("₹38,500");
  });

  it("rejects fractional or negative money", () => {
    expect(() => formatMoneyPaise(100.5, "INR", "en-IN")).toThrow();
    expect(() => formatMoneyPaise(-100, "INR", "en-IN")).toThrow();
  });
});
