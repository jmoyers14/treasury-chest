import { describe, expect, it } from "vitest";
import { marketDateOf, monthsBetween, yearMonthOf } from "./dates.ts";

describe("marketDateOf", () => {
  it("is New York's date, not UTC's, on New Year's Eve", () => {
    // 03:00 UTC on New Year's Day is still 22:00 on New Year's Eve in New York.
    const newYearsDayInUtc = new Date("2027-01-01T03:00:00Z");

    expect(marketDateOf(newYearsDayInUtc)).toBe("2026-12-31");
  });

  it("matches UTC's date once New York reaches the same day", () => {
    expect(marketDateOf(new Date("2027-01-01T15:00:00Z"))).toBe("2027-01-01");
  });
});

describe("yearMonthOf", () => {
  it("reads the year and month of a YYYY-MM-DD date", () => {
    expect(yearMonthOf("2026-03-09")).toEqual({ year: 2026, month: 3 });
  });
});

describe("monthsBetween", () => {
  it("is a single month when from and through are the same", () => {
    const december = { year: 2026, month: 12 };

    expect(monthsBetween(december, december)).toEqual([december]);
  });

  it("rolls over from December to January of the next year", () => {
    const months = monthsBetween(
      { year: 2026, month: 11 },
      { year: 2027, month: 2 },
    );

    expect(months).toEqual([
      { year: 2026, month: 11 },
      { year: 2026, month: 12 },
      { year: 2027, month: 1 },
      { year: 2027, month: 2 },
    ]);
  });

  it("is empty when from is later than through", () => {
    expect(
      monthsBetween({ year: 2027, month: 1 }, { year: 2026, month: 12 }),
    ).toEqual([]);
  });
});
