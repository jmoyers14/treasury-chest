// Treasury dates are New York market days, so "today" and "this month" are
// New York's, not UTC's.
const MARKET_TIME_ZONE = "America/New_York";

export interface YearMonth {
  year: number;
  /** 1–12. */
  month: number;
}

/** The New York market date (YYYY-MM-DD) at `instant`. */
export const marketDateOf = (instant: Date): string =>
  // en-CA formats as YYYY-MM-DD.
  instant.toLocaleDateString("en-CA", { timeZone: MARKET_TIME_ZONE });

/** The year and month of a YYYY-MM-DD date. */
export const yearMonthOf = (date: string): YearMonth => ({
  year: Number(date.slice(0, 4)),
  month: Number(date.slice(5, 7)),
});

/** Every month from `from` through `through`, inclusive; empty if `from` is later. */
export const monthsBetween = (
  from: YearMonth,
  through: YearMonth,
): YearMonth[] => {
  const months: YearMonth[] = [];
  let { year, month } = from;
  while (year * 12 + month <= through.year * 12 + through.month) {
    months.push({ year, month });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
};
