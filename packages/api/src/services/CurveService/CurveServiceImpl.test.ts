import { describe, expect, it } from "vitest";
import { CURVE_SOURCE_TOKEN } from "../../integrations/tokens.ts";
import { FixtureCurveSource } from "../../testing/FixtureCurveSource.ts";
import { buildTestContainer } from "../../testing/testContainer.ts";
import { CURVE_SERVICE_TOKEN, INGESTION_SERVICE_TOKEN } from "../tokens.ts";
import type { IngestionService } from "../IngestionService/IngestionService.ts";
import type { CurveService } from "./CurveService.ts";

const buildCurveService = async (
  fixtureFileByPeriod: Record<string, string>,
) => {
  const container = buildTestContainer();
  container.registerInstance(
    CURVE_SOURCE_TOKEN,
    new FixtureCurveSource(fixtureFileByPeriod),
  );
  await container.resolve<IngestionService>(INGESTION_SERVICE_TOKEN).run();
  return container.resolve<CurveService>(CURVE_SERVICE_TOKEN);
};

describe("CurveService", () => {
  it("has no latest curve before the first ingestion", async () => {
    const curveService = await buildCurveService({});

    expect(curveService.latest()).toBeNull();
  });

  it("returns the latest curve with its points in TERMS order", async () => {
    const curveService = await buildCurveService({
      "2026": "treasury-2026-12.xml",
    });

    const latest = curveService.latest();

    expect(latest).toMatchObject({
      asOf: "2026-12-11",
      fetchedAt: "2026-12-01T15:00:00.000Z",
      source: "treasury_par_daily",
    });
    expect(latest?.points.map((point) => point.term)).toEqual([
      "1M",
      "1.5M",
      "2M",
      "3M",
      "4M",
      "6M",
      "1Y",
      "2Y",
      "3Y",
      "5Y",
      "7Y",
      "10Y",
      "20Y",
      "30Y",
    ]);
  });

  it("on or before a market holiday returns the last day Treasury published", async () => {
    const curveService = await buildCurveService({
      "2025": "treasury-2025-02.xml",
    });

    // Monday 2025-02-17 was Presidents' Day; the Friday before is the answer.
    expect(curveService.onOrBefore("2025-02-17")?.asOf).toBe("2025-02-14");
    expect(curveService.onOrBefore("2025-02-18")?.asOf).toBe("2025-02-18");
  });

  it("has nothing on or before a date older than every stored day", async () => {
    const curveService = await buildCurveService({
      "2025": "treasury-2025-02.xml",
    });

    expect(curveService.onOrBefore("2025-01-31")).toBeNull();
  });
});
