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

const SATURDAY = 6;
const SUNDAY = 0;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Weekdays after `from` up to and including `through` (both YYYY-MM-DD): a
 * Friday to the next Monday is 1. There is no holiday calendar. Zero when
 * `through` isn't after `from`.
 */
export const businessDaysBetween = (from: string, through: string): number => {
  // YYYY-MM-DD parses as UTC midnight, so stepping whole UTC days never
  // crosses a daylight-saving change.
  const throughMs = Date.parse(through);
  let count = 0;
  for (
    let dayMs = Date.parse(from) + MS_PER_DAY;
    dayMs <= throughMs;
    dayMs += MS_PER_DAY
  ) {
    const weekday = new Date(dayMs).getUTCDay();
    if (weekday !== SATURDAY && weekday !== SUNDAY) {
      count += 1;
    }
  }
  return count;
};

const pad2 = (value: number): string => String(value).padStart(2, "0");

/**
 * The date `months` calendar months before `date` (both YYYY-MM-DD), on the
 * same day of the month, or the month's last day when it has no such day:
 * one month before Mar 31 is Feb 28.
 */
export const dateMonthsBefore = (date: string, months: number): string => {
  const { year, month } = yearMonthOf(date);
  const day = Number(date.slice(8, 10));
  const monthIndex = year * 12 + (month - 1) - months;
  const targetYear = Math.floor(monthIndex / 12);
  const targetMonth = (monthIndex % 12) + 1;
  // Day 0 of the following month is the last day of the target month.
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return `${targetYear}-${pad2(targetMonth)}-${pad2(Math.min(day, lastDay))}`;
};
