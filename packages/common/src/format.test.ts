import { describe, expect, it } from "vitest";
import {
  formatBps,
  formatCents,
  formatDollarText,
  formatMarketDate,
  formatMonthDay,
  formatTimestamp,
} from "./format.ts";

describe("formatBps", () => {
  it("shows basis points as a percent to two decimals", () => {
    expect(formatBps(437)).toBe("4.37%");
  });

  it("keeps trailing zeros", () => {
    expect(formatBps(450)).toBe("4.50%");
    expect(formatBps(400)).toBe("4.00%");
  });

  it("pads yields under one percent", () => {
    expect(formatBps(5)).toBe("0.05%");
    expect(formatBps(0)).toBe("0.00%");
  });

  it("shows double-digit yields", () => {
    expect(formatBps(1525)).toBe("15.25%");
  });
});

describe("formatMarketDate", () => {
  it("shows a YYYY-MM-DD date as MMM D, YYYY", () => {
    expect(formatMarketDate("2026-12-11")).toBe("Dec 11, 2026");
  });

  it("drops the leading zero from the day", () => {
    expect(formatMarketDate("2026-01-02")).toBe("Jan 2, 2026");
  });
});

describe("formatCents", () => {
  it("shows cents as whole dollars with separators", () => {
    expect(formatCents(500_000_000)).toBe("$5,000,000");
    expect(formatCents(1_000_000_000_000)).toBe("$10,000,000,000");
  });

  it("rounds to the nearest dollar", () => {
    expect(formatCents(5_300_049)).toBe("$53,000");
    expect(formatCents(5_300_050)).toBe("$53,001");
    expect(formatCents(0)).toBe("$0");
  });
});

describe("formatDollarText", () => {
  it("adds separators as the user types", () => {
    expect(formatDollarText("5000000")).toBe("5,000,000");
    expect(formatDollarText("5,0000")).toBe("50,000");
  });

  it("drops anything that isn't a digit, and leading zeros", () => {
    expect(formatDollarText("$1.5m")).toBe("15");
    expect(formatDollarText("007")).toBe("7");
    expect(formatDollarText("abc")).toBe("");
  });

  it("keeps every digit of an amount past Number's safe range", () => {
    expect(formatDollarText("12345678901234567890")).toBe(
      "12,345,678,901,234,567,890",
    );
  });
});

describe("formatMonthDay", () => {
  it("shows a YYYY-MM-DD date as MMM D", () => {
    expect(formatMonthDay("2026-12-11")).toBe("Dec 11");
    expect(formatMonthDay("2027-01-02")).toBe("Jan 2");
  });
});

describe("formatTimestamp", () => {
  it("shows a UTC timestamp as MMM D, h:mm AM/PM in the given time zone", () => {
    expect(
      formatTimestamp("2026-12-12T14:14:00.000Z", "America/New_York"),
    ).toBe("Dec 12, 9:14 AM");
    expect(
      formatTimestamp("2026-12-11T19:31:00.000Z", "America/New_York"),
    ).toBe("Dec 11, 2:31 PM");
  });
});
