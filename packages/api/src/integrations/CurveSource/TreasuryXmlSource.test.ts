import "reflect-metadata";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFixture } from "../../testing/FixtureCurveSource.ts";
import { TreasuryXmlSource } from "./TreasuryXmlSource.ts";

const stubFetchWith = (xml: string) => {
  const fetchStub = vi.fn(async () => new Response(xml, { status: 200 }));
  vi.stubGlobal("fetch", fetchStub);
  return fetchStub;
};

describe("TreasuryXmlSource", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps every feed field to its term in basis points, in TERMS order", async () => {
    stubFetchWith(readFixture("treasury-2026-12.xml"));

    const days = await new TreasuryXmlSource().fetchMonth(2026, 12);

    expect(days.map((day) => day.asOf)).toEqual([
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
    ]);
    expect(days[2]?.points).toEqual([
      { term: "1M", yieldBps: 429 },
      { term: "1.5M", yieldBps: 432 },
      { term: "2M", yieldBps: 438 },
      { term: "3M", yieldBps: 437 },
      { term: "4M", yieldBps: 447 },
      { term: "6M", yieldBps: 455 },
      { term: "1Y", yieldBps: 469 },
      { term: "2Y", yieldBps: 474 },
      { term: "3Y", yieldBps: 472 },
      { term: "5Y", yieldBps: 473 },
      { term: "7Y", yieldBps: 480 },
      { term: "10Y", yieldBps: 488 },
      { term: "20Y", yieldBps: 530 },
      { term: "30Y", yieldBps: 526 },
    ]);
  });

  it("gives no point for a term the day doesn't publish", async () => {
    stubFetchWith(readFixture("treasury-2025-02.xml"));

    const days = await new TreasuryXmlSource().fetchMonth(2025, 2);

    const [beforeSixWeekBill, , afterSixWeekBill] = days;
    expect(beforeSixWeekBill?.asOf).toBe("2025-02-13");
    expect(beforeSixWeekBill?.points.map((point) => point.term)).not.toContain(
      "1.5M",
    );
    expect(beforeSixWeekBill?.points).toHaveLength(13);
    expect(afterSixWeekBill?.asOf).toBe("2025-02-18");
    expect(afterSixWeekBill?.points).toHaveLength(14);
  });

  it("asks for a year or a zero-padded month", async () => {
    const fetchStub = stubFetchWith("<feed></feed>");
    const source = new TreasuryXmlSource();

    const yearDays = await source.fetchYear(2025);
    await source.fetchMonth(2026, 3);

    expect(yearDays).toEqual([]);
    const urls = fetchStub.mock.calls.map((call) => String(call.at(0)));
    expect(urls[0]).toMatch(/&field_tdr_date_value=2025$/);
    expect(urls[1]).toMatch(/&field_tdr_date_value_month=202603$/);
  });

  it("rejects when Treasury answers with an error status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("down", { status: 503 })),
    );

    await expect(new TreasuryXmlSource().fetchYear(2026)).rejects.toThrow(
      /503/,
    );
  });
});
