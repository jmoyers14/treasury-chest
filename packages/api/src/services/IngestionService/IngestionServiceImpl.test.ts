import type { DependencyContainer } from "tsyringe";
import { describe, expect, it } from "vitest";
import type { Database } from "../../data-access/Database.ts";
import { DATABASE_TOKEN } from "../../data-access/tokens.ts";
import {
  CLOCK_TOKEN,
  CURVE_SOURCE_TOKEN,
  LOGGER_TOKEN,
} from "../../integrations/tokens.ts";
import { FixedClock } from "../../testing/FixedClock.ts";
import { FixtureCurveSource } from "../../testing/FixtureCurveSource.ts";
import { UnreachableCurveSource } from "../../testing/UnreachableCurveSource.ts";
import type { CurveSource } from "../../integrations/CurveSource/CurveSource.ts";
import type { RecordingLogger } from "../../testing/RecordingLogger.ts";
import { buildTestContainer, TEST_NOW } from "../../testing/testContainer.ts";
import type { CurveService } from "../CurveService/CurveService.ts";
import { TreasuryUnavailableError } from "../errors.ts";
import { CURVE_SERVICE_TOKEN, INGESTION_SERVICE_TOKEN } from "../tokens.ts";
import type { IngestionService } from "./IngestionService.ts";

const DECEMBER = "treasury-2026-12.xml";
const DECEMBER_REVISED = "treasury-2026-12-revised.xml";
const DECEMBER_INVALID = "treasury-2026-12-invalid.xml";
const FEBRUARY_2025 = "treasury-2025-02.xml";

interface Count {
  count: number;
}

/**
 * Runs ingestion against the container's database with its own source and
 * clock. A child scope gets fresh services, so a later run can have a later
 * "now" while sharing the stored snapshots.
 */
const runIngestion = (
  container: DependencyContainer,
  source: CurveSource,
  now: Date = TEST_NOW,
) => {
  const scope = container.createChildContainer();
  scope.registerInstance(CURVE_SOURCE_TOKEN, source);
  scope.registerInstance(CLOCK_TOKEN, new FixedClock(now));
  return scope.resolve<IngestionService>(INGESTION_SERVICE_TOKEN).run();
};

const countOf = (container: DependencyContainer, sql: string): number => {
  const row = container
    .resolve<Database>(DATABASE_TOKEN)
    .prepare<[], Count>(sql)
    .get() as Count;
  return row.count;
};

const curveServiceIn = (container: DependencyContainer) =>
  container.resolve<CurveService>(CURVE_SERVICE_TOKEN);

const loggerIn = (container: DependencyContainer) =>
  container.resolve<RecordingLogger>(LOGGER_TOKEN);

describe("IngestionService.run", () => {
  it("stores one snapshot per day however many times the same feed is ingested", async () => {
    const container = buildTestContainer();
    const source = new FixtureCurveSource({
      "2026": DECEMBER,
      "2026-12": DECEMBER,
    });

    const first = await runIngestion(container, source);
    const second = await runIngestion(container, source);

    expect(first).toEqual({ fetchedDays: 3, inserted: 3, revised: 0 });
    expect(second).toEqual({ fetchedDays: 3, inserted: 0, revised: 0 });
    expect(
      countOf(container, "SELECT COUNT(*) AS count FROM curve_snapshots"),
    ).toBe(3);
  });

  it("stores a revised day as a new snapshot with the same asOf, and latest returns it", async () => {
    const container = buildTestContainer();
    await runIngestion(container, new FixtureCurveSource({ "2026": DECEMBER }));
    const original = curveServiceIn(container).latest();
    const revisedAt = new Date("2026-12-15T15:00:00Z");

    const summary = await runIngestion(
      container,
      new FixtureCurveSource({ "2026-12": DECEMBER_REVISED }),
      revisedAt,
    );

    expect(summary).toEqual({ fetchedDays: 3, inserted: 0, revised: 1 });
    const latest = curveServiceIn(container).latest();
    expect(latest?.asOf).toBe("2026-12-11");
    expect(latest?.snapshotId).not.toBe(original?.snapshotId);
    expect(latest?.fetchedAt).toBe(revisedAt.toISOString());
    expect(latest?.points.find((point) => point.term === "10Y")?.yieldBps).toBe(
      491,
    );
    expect(
      countOf(
        container,
        "SELECT COUNT(*) AS count FROM curve_snapshots WHERE as_of = '2026-12-11'",
      ),
    ).toBe(2);
    expect(loggerIn(container).messages).toContain(
      "Treasury revised 2026-12-11",
    );
  });

  it("stores no point for a term the day doesn't publish, not a zero", async () => {
    const container = buildTestContainer();

    await runIngestion(
      container,
      new FixtureCurveSource({ "2025": FEBRUARY_2025 }),
    );

    const beforeSixWeekBill =
      curveServiceIn(container).onOrBefore("2025-02-13");
    expect(beforeSixWeekBill?.asOf).toBe("2025-02-13");
    expect(beforeSixWeekBill?.points).toHaveLength(13);
    expect(beforeSixWeekBill?.points.map((point) => point.term)).not.toContain(
      "1.5M",
    );
    expect(
      countOf(
        container,
        `SELECT COUNT(*) AS count FROM curve_points
         JOIN curve_snapshots ON curve_snapshots.id = curve_points.snapshot_id
         WHERE as_of = '2025-02-13' AND term = '1.5M'`,
      ),
    ).toBe(0);
  });

  it("drops and logs an invalid day and stores the rest", async () => {
    const container = buildTestContainer();

    const summary = await runIngestion(
      container,
      new FixtureCurveSource({ "2026": DECEMBER_INVALID }),
    );

    expect(summary).toEqual({ fetchedDays: 3, inserted: 2, revised: 0 });
    expect(curveServiceIn(container).onOrBefore("2026-12-10")?.asOf).toBe(
      "2026-12-09",
    );
    expect(curveServiceIn(container).latest()?.asOf).toBe("2026-12-11");
    expect(loggerIn(container).messages).toEqual([
      expect.stringContaining("Dropped invalid Treasury day 2026-12-10"),
    ]);
  });

  it("fetches the current and previous year when nothing is stored", async () => {
    const container = buildTestContainer();
    const source = new FixtureCurveSource({});

    const summary = await runIngestion(container, source);

    expect(source.requests).toEqual([{ year: 2025 }, { year: 2026 }]);
    expect(summary).toEqual({ fetchedDays: 0, inserted: 0, revised: 0 });
  });

  it("takes the current year from New York's date, not UTC's", async () => {
    const container = buildTestContainer();
    const source = new FixtureCurveSource({});
    // 03:00 UTC on New Year's Day is still New Year's Eve in New York.
    const newYearsEveInNewYork = new Date("2027-01-01T03:00:00Z");

    await runIngestion(container, source, newYearsEveInNewYork);

    expect(source.requests).toEqual([{ year: 2025 }, { year: 2026 }]);
  });

  it("fetches every month from the latest stored day's month through the current month", async () => {
    const container = buildTestContainer();
    await runIngestion(container, new FixtureCurveSource({ "2026": DECEMBER }));
    const source = new FixtureCurveSource({});

    await runIngestion(container, source, new Date("2027-02-03T15:00:00Z"));

    expect(source.requests).toEqual([
      { year: 2026, month: 12 },
      { year: 2027, month: 1 },
      { year: 2027, month: 2 },
    ]);
  });

  it("shares one run between overlapping callers", async () => {
    const container = buildTestContainer();
    const source = new FixtureCurveSource({ "2026": DECEMBER });
    container.registerInstance(CURVE_SOURCE_TOKEN, source);
    const ingestionService = container.resolve<IngestionService>(
      INGESTION_SERVICE_TOKEN,
    );

    const first = ingestionService.run();
    const second = ingestionService.run();
    const summary = await first;

    expect(second).toBe(first);
    expect(source.requests).toHaveLength(2);
    expect(summary.inserted).toBe(3);
    expect(
      countOf(container, "SELECT COUNT(*) AS count FROM curve_snapshots"),
    ).toBe(3);
  });

  it("starts a fresh run once the previous one has finished", async () => {
    const container = buildTestContainer();
    const source = new FixtureCurveSource({ "2026": DECEMBER });
    container.registerInstance(CURVE_SOURCE_TOKEN, source);
    const ingestionService = container.resolve<IngestionService>(
      INGESTION_SERVICE_TOKEN,
    );

    await ingestionService.run();
    await ingestionService.run();

    expect(source.requests).toEqual([
      { year: 2025 },
      { year: 2026 },
      { year: 2026, month: 12 },
    ]);
  });

  it("reports an unreachable Treasury as TreasuryUnavailableError and stores nothing", async () => {
    const container = buildTestContainer();

    const result = runIngestion(container, new UnreachableCurveSource());

    await expect(result).rejects.toBeInstanceOf(TreasuryUnavailableError);
    expect(curveServiceIn(container).latest()).toBeNull();
    expect(loggerIn(container).messages).toEqual([
      expect.stringContaining("Couldn't fetch Treasury's feed"),
    ]);
  });
});
