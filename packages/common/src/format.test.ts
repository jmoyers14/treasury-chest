import { describe, expect, it } from "vitest";
import { formatBps, formatMarketDate } from "./format.ts";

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
