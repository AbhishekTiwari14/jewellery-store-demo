export type ReportingPeriod = Readonly<{ from: string; to: string }>;

export function reportingDateKeys(from: string, to: string): string[] {
  const result: string[] = [];
  const cursor = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  while (cursor <= end) {
    result.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

export function shiftReportingDay(day: string, amount: number): string {
  const value = new Date(`${day}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

export function reportingDayInTimezone(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { day: "2-digit", month: "2-digit", timeZone: timezone, year: "numeric" }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function timezoneOffset(at: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { day: "2-digit", hour: "2-digit", hour12: false, hourCycle: "h23", minute: "2-digit", month: "2-digit", second: "2-digit", timeZone: timezone, year: "numeric" }).formatToParts(at);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return Date.UTC(Number(value.year), Number(value.month) - 1, Number(value.day), Number(value.hour) % 24, Number(value.minute), Number(value.second)) - at.getTime();
}

export function reportingDayBoundary(day: string, timezone: string): Date {
  const guess = new Date(`${day}T00:00:00.000Z`);
  let result = new Date(guess.getTime() - timezoneOffset(guess, timezone));
  result = new Date(guess.getTime() - timezoneOffset(result, timezone));
  return result;
}

export function previousReportingPeriod<TPeriod extends ReportingPeriod>(range: TPeriod): ReportingPeriod {
  const length = reportingDateKeys(range.from, range.to).length;
  return { from: shiftReportingDay(range.from, -length), to: shiftReportingDay(range.from, -1) };
}
