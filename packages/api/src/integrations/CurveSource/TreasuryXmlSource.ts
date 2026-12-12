import type { Term } from "@treasury-chest/common";
import { XMLParser } from "fast-xml-parser";
import { injectable } from "tsyringe";
import type { CurveDay, CurveSource } from "./CurveSource.ts";

const FEED_URL =
  "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve";
const TIMEOUT_MS = 10_000;

// The only place the feed's field names appear. BC_30YEARDISPLAY duplicates
// BC_30YEAR, so it is left out. Listed in TERMS order, so points come out in it.
const TERM_BY_FIELD: [field: string, term: Term][] = [
  ["BC_1MONTH", "1M"],
  ["BC_1_5MONTH", "1.5M"],
  ["BC_2MONTH", "2M"],
  ["BC_3MONTH", "3M"],
  ["BC_4MONTH", "4M"],
  ["BC_6MONTH", "6M"],
  ["BC_1YEAR", "1Y"],
  ["BC_2YEAR", "2Y"],
  ["BC_3YEAR", "3Y"],
  ["BC_5YEAR", "5Y"],
  ["BC_7YEAR", "7Y"],
  ["BC_10YEAR", "10Y"],
  ["BC_20YEAR", "20Y"],
  ["BC_30YEAR", "30Y"],
];

/** A whole year, or one month of it (1–12). */
export interface FeedPeriod {
  year: number;
  month?: number;
}

/** Treasury's daily par yield curve XML feed: keyless plain GETs. */
@injectable()
export class TreasuryXmlSource implements CurveSource {
  readonly name = "treasury_par_daily";

  private readonly parser = new XMLParser({
    removeNSPrefix: true,
    ignoreAttributes: true,
    parseTagValue: false,
    isArray: (tagName) => tagName === "entry",
  });

  fetchYear(year: number): Promise<CurveDay[]> {
    return this.fetchDays({ year });
  }

  fetchMonth(year: number, month: number): Promise<CurveDay[]> {
    return this.fetchDays({ year, month });
  }

  /** The network call, kept apart so the test fixture source can serve saved XML through the same parser. */
  protected async fetchXml(period: FeedPeriod): Promise<string> {
    const url = this.urlFor(period);
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Treasury feed answered ${response.status} for ${url}`);
    }
    return response.text();
  }

  private async fetchDays(period: FeedPeriod): Promise<CurveDay[]> {
    const xml = await this.fetchXml(period);
    const feed: unknown = this.parser.parse(xml);
    const entries = fieldOf(fieldOf(feed, "feed"), "entry");
    if (!Array.isArray(entries)) {
      return [];
    }
    return entries.map((entry) =>
      this.dayFrom(fieldOf(fieldOf(entry, "content"), "properties")),
    );
  }

  private urlFor({ year, month }: FeedPeriod): string {
    if (month === undefined) {
      return `${FEED_URL}&field_tdr_date_value=${year}`;
    }
    const yearMonth = `${year}${String(month).padStart(2, "0")}`;
    return `${FEED_URL}&field_tdr_date_value_month=${yearMonth}`;
  }

  /** An absent or empty field means Treasury published no yield for that term: no point, never a zero. */
  private dayFrom(properties: unknown): CurveDay {
    const newDate = fieldOf(properties, "NEW_DATE");
    const points: CurveDay["points"] = [];
    for (const [field, term] of TERM_BY_FIELD) {
      const percent = fieldOf(properties, field);
      if (typeof percent !== "string" || percent.trim() === "") {
        continue;
      }
      points.push({ term, yieldBps: Math.round(Number(percent) * 100) });
    }
    // NEW_DATE is "2026-12-01T00:00:00"; anything malformed fails validation in ingestion.
    return {
      asOf: typeof newDate === "string" ? newDate.slice(0, 10) : "",
      points,
    };
  }
}

const fieldOf = (value: unknown, key: string): unknown => {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  return (value as Record<string, unknown>)[key];
};
