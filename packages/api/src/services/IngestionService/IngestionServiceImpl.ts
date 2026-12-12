import { randomUUID } from "node:crypto";
import {
  marketDateOf,
  monthsBetween,
  TERMS,
  yearMonthOf,
} from "@treasury-chest/common";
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
import { TreasuryUnavailableError } from "../errors.ts";
import type { IngestionService, IngestionSummary } from "./IngestionService.ts";

// Treasury floors its par curve at zero; 25% is far above anything it has
// published, so a value outside this range is a feed error.
const MAX_YIELD_BPS = 2_500;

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
    // Startup and curves.refresh (or two refreshes) can overlap; they share
    // one run so Treasury is fetched once and days are stored once.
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
   * An empty DB gets the current and previous year, so a full year of
   * history is stored even in early January. Otherwise every month from the
   * latest stored day through this one: re-fetching the current month is how
   * a revision to a stored day is seen.
   */
  private async fetchDays(): Promise<CurveDay[]> {
    const today = marketDateOf(this.clock.now());
    const latest = this.curveRepository.latest();
    const requests = latest
      ? monthsBetween(yearMonthOf(latest.asOf), yearMonthOf(today)).map(
          ({ year, month }) => this.curveSource.fetchMonth(year, month),
        )
      : [
          this.curveSource.fetchYear(yearMonthOf(today).year - 1),
          this.curveSource.fetchYear(yearMonthOf(today).year),
        ];
    try {
      const responses = await Promise.all(requests);
      return responses.flat();
    } catch (error) {
      // Not logged here: every caller logs or returns the error, so logging
      // it too would report one outage twice.
      const detail = error instanceof Error ? error.message : String(error);
      throw new TreasuryUnavailableError(
        `Couldn't fetch Treasury's feed: ${detail}`,
      );
    }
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
}

/** Compares two days' points regardless of order. */
const keyOf = (points: CurvePoint[]): string =>
  TERMS.map(
    (term) => points.find((point) => point.term === term)?.yieldBps ?? "-",
  ).join(",");
