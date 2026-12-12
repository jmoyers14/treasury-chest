import { randomUUID } from "node:crypto";
import { TERMS } from "@treasury-chest/common";
import { inject, injectable } from "tsyringe";
import { z } from "zod";
import type {
  CurvePoint,
  CurveRepository,
} from "../../data-access/repositories/CurveRepository/CurveRepository.ts";
import {
  CURVE_REPOSITORY_TOKEN,
  TRANSACTION_TOKEN,
} from "../../data-access/tokens.ts";
import type { Transaction } from "../../data-access/Transaction/Transaction.ts";
import type { Clock } from "../../integrations/Clock/Clock.ts";
import type {
  CurveDay,
  CurveSource,
} from "../../integrations/CurveSource/CurveSource.ts";
import type { Logger } from "../../integrations/Logger/Logger.ts";
import {
  CLOCK_TOKEN,
  CURVE_SOURCE_TOKEN,
  LOGGER_TOKEN,
} from "../../integrations/tokens.ts";
import type { IngestionService, IngestionSummary } from "./IngestionService.ts";

// Treasury floors its par curve at zero; 25% is far above anything it has
// published, so a value outside this range is a feed error.
const MAX_YIELD_BPS = 2_500;
// Treasury dates are New York market days, so "this month" is New York's.
const MARKET_TIME_ZONE = "America/New_York";

const VALID_DAY = z.object({
  asOf: z.iso.date(),
  points: z
    .array(
      z.object({
        term: z.enum(TERMS),
        yieldBps: z.number().int().min(0).max(MAX_YIELD_BPS),
      }),
    )
    .min(1),
});

interface YearMonth {
  year: number;
  month: number;
}

interface StoreResult {
  inserted: number;
  revisedAsOfs: string[];
}

@injectable()
export class IngestionServiceImpl implements IngestionService {
  private inFlight: Promise<IngestionSummary> | null = null;

  constructor(
    @inject(TRANSACTION_TOKEN) private readonly transaction: Transaction,
    @inject(CURVE_REPOSITORY_TOKEN)
    private readonly curveRepository: CurveRepository,
    @inject(CURVE_SOURCE_TOKEN) private readonly curveSource: CurveSource,
    @inject(CLOCK_TOKEN) private readonly clock: Clock,
    @inject(LOGGER_TOKEN) private readonly logger: Logger,
  ) {}

  run(): Promise<IngestionSummary> {
    // Startup, `curves.refresh` and a double-clicked Retry can overlap; they
    // share one run so Treasury is fetched once and days are stored once.
    if (!this.inFlight) {
      this.inFlight = this.ingest().finally(() => {
        this.inFlight = null;
      });
    }
    return this.inFlight;
  }

  private async ingest(): Promise<IngestionSummary> {
    const fetchedDays = await this.fetchDays();
    const validDays = this.validDaysIn(fetchedDays);
    const fetchedAt = this.clock.now().toISOString();
    const { inserted, revisedAsOfs } = this.transaction.run(() =>
      this.store(validDays, fetchedAt),
    );
    for (const asOf of revisedAsOfs) {
      this.logger.info(`Treasury revised ${asOf}`);
    }
    return {
      fetchedDays: fetchedDays.length,
      inserted,
      revised: revisedAsOfs.length,
    };
  }

  /**
   * An empty DB gets the current and previous year, so the "1 year ago"
   * overlay has data even in early January. Otherwise every month from the
   * latest stored day through this one: re-fetching the current month is how
   * a revision to a stored day is seen.
   */
  private async fetchDays(): Promise<CurveDay[]> {
    const today = this.marketToday();
    const latest = this.curveRepository.latest();
    const requests = latest
      ? monthsBetween(yearMonthOf(latest.asOf), yearMonthOf(today)).map(
          ({ year, month }) => this.curveSource.fetchMonth(year, month),
        )
      : [
          this.curveSource.fetchYear(yearMonthOf(today).year - 1),
          this.curveSource.fetchYear(yearMonthOf(today).year),
        ];
    const responses = await Promise.all(requests);
    return responses.flat();
  }

  private validDaysIn(days: CurveDay[]): CurveDay[] {
    return days.flatMap((day) => {
      const result = VALID_DAY.safeParse(day);
      if (result.success) {
        return [result.data];
      }
      const problems = result.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ");
      this.logger.warn(
        `Dropped invalid Treasury day ${day.asOf || "(no date)"}: ${problems}`,
      );
      return [];
    });
  }

  /** Runs inside the transaction: a day is inserted if new, skipped if identical, and re-inserted if Treasury changed it. */
  private store(days: CurveDay[], fetchedAt: string): StoreResult {
    let inserted = 0;
    const revisedAsOfs: string[] = [];
    for (const day of days) {
      const stored = this.curveRepository.newestFor(day.asOf);
      if (stored && keyOf(stored.points) === keyOf(day.points)) {
        continue;
      }
      this.curveRepository.insert({
        snapshotId: randomUUID(),
        asOf: day.asOf,
        fetchedAt,
        source: this.curveSource.name,
        points: day.points,
      });
      if (stored) {
        revisedAsOfs.push(day.asOf);
      } else {
        inserted += 1;
      }
    }
    return { inserted, revisedAsOfs };
  }

  private marketToday(): string {
    // en-CA formats as YYYY-MM-DD.
    return this.clock
      .now()
      .toLocaleDateString("en-CA", { timeZone: MARKET_TIME_ZONE });
  }
}

const yearMonthOf = (date: string): YearMonth => ({
  year: Number(date.slice(0, 4)),
  month: Number(date.slice(5, 7)),
});

const monthsBetween = (from: YearMonth, through: YearMonth): YearMonth[] => {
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

/** Compares two days' points regardless of order. */
const keyOf = (points: CurvePoint[]): string =>
  TERMS.map(
    (term) => points.find((point) => point.term === term)?.yieldBps ?? "-",
  ).join(",");
