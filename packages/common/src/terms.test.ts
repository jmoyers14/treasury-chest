import { describe, expect, it } from "vitest";
import { TERMS, yearsFor } from "./terms.ts";

describe("yearsFor", () => {
  it("is months over 12 for month terms, including 1.5M", () => {
    expect(yearsFor("1M")).toBe(1 / 12);
    expect(yearsFor("1.5M")).toBe(1.5 / 12);
    expect(yearsFor("6M")).toBe(0.5);
  });

  it("is the number of years for year terms", () => {
    expect(yearsFor("1Y")).toBe(1);
    expect(yearsFor("30Y")).toBe(30);
  });

  it("grows with every term in TERMS order", () => {
    const years = TERMS.map(yearsFor);

    expect(years).toEqual([...years].sort((a, b) => a - b));
    expect(new Set(years).size).toBe(TERMS.length);
  });
});
