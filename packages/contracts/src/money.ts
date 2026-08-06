import { z } from "zod";

export const PAISE_PER_RUPEE = 100 as const;

export const moneyPaiseSchema = z
  .number()
  .int("Money must be stored as integer paise.")
  .min(0, "Money cannot be negative.")
  .max(Number.MAX_SAFE_INTEGER, "Money exceeds the safe integer range.")
  .brand<"MoneyPaise">();

export type MoneyPaise = z.infer<typeof moneyPaiseSchema>;

const inrFormatter = new Intl.NumberFormat("en-IN", {
  currency: "INR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
  style: "currency",
});

export function formatInr(paise: MoneyPaise): string {
  return inrFormatter.format(paise / PAISE_PER_RUPEE);
}
