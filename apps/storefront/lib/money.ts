export function formatMoneyPaise(
  paise: number,
  currency: "INR",
  locale: "en-IN",
): string {
  if (!Number.isSafeInteger(paise) || paise < 0) {
    throw new Error("Money must be a non-negative safe integer in paise.");
  }

  return new Intl.NumberFormat(locale, {
    currency,
    maximumFractionDigits: 0,
    style: "currency",
  }).format(paise / 100);
}
