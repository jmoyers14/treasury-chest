import { describe, expect, it } from "vitest";
import {
  businessDaysBetween,
  dateMonthsBefore,
  marketDateOf,
  monthsBetween,
  yearMonthOf,
} from "./dates.ts";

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

describe("businessDaysBetween", () => {
  it("is 1 from a Friday to the next Monday", () => {
    expect(businessDaysBetween("2026-12-11", "2026-12-14")).toBe(1);
  });

  it("counts only weekdays across a weekend", () => {
    // Wednesday to the next Tuesday: Thu, Fri, Mon, Tue.
    expect(businessDaysBetween("2026-12-09", "2026-12-15")).toBe(4);
  });

  it("is 0 on the same day and when through is earlier", () => {
    expect(businessDaysBetween("2026-12-11", "2026-12-11")).toBe(0);
    expect(businessDaysBetween("2026-12-14", "2026-12-11")).toBe(0);
  });

  it("is 0 from a Friday to the Sunday after it", () => {
    expect(businessDaysBetween("2026-12-11", "2026-12-13")).toBe(0);
  });

  it("crosses a month and a daylight-saving change", () => {
    // Friday Oct 30 to Monday Nov 2, 2026 (US clocks change on Nov 1).
    expect(businessDaysBetween("2026-10-30", "2026-11-02")).toBe(1);
  });
});

describe("dateMonthsBefore", () => {
  it("keeps the day of the month one month back", () => {
    expect(dateMonthsBefore("2026-12-11", 1)).toBe("2026-11-11");
  });

  it("crosses into the previous year", () => {
    expect(dateMonthsBefore("2026-01-15", 1)).toBe("2025-12-15");
  });

  it("is the same day a year back for 12 months", () => {
    expect(dateMonthsBefore("2026-12-11", 12)).toBe("2025-12-11");
  });

  it("clamps to the last day of a shorter month", () => {
    expect(dateMonthsBefore("2026-03-31", 1)).toBe("2026-02-28");
  });

  it("gives Feb 28 a year after a leap day", () => {
    expect(dateMonthsBefore("2029-02-28", 12)).toBe("2028-02-28");
    expect(dateMonthsBefore("2028-02-29", 12)).toBe("2027-02-28");
  });
});
