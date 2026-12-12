import { readFileSync } from "node:fs";
import {
  type FeedPeriod,
  TreasuryXmlSource,
} from "../integrations/CurveSource/TreasuryXmlSource.ts";

/** What Treasury answers for a period with no data yet. */
const EMPTY_FEED = "<feed></feed>";

export const readFixture = (fileName: string): string =>
  readFileSync(new URL(`./fixtures/${fileName}`, import.meta.url), "utf8");

/**
 * The real Treasury parser fed saved XML instead of the network. Keys are
 * "2026" for a year or "2026-12" for a month; a period with no fixture gets an
 * empty feed. `requests` records what ingestion asked for.
 */
export class FixtureCurveSource extends TreasuryXmlSource {
  readonly requests: FeedPeriod[] = [];

  constructor(private readonly fixtureFileByPeriod: Record<string, string>) {
    super();
  }

  protected override async fetchXml(period: FeedPeriod): Promise<string> {
    this.requests.push(period);
    const fileName = this.fixtureFileByPeriod[this.keyFor(period)];
    return fileName ? readFixture(fileName) : EMPTY_FEED;
  }

  private keyFor({ year, month }: FeedPeriod): string {
    return month === undefined
      ? String(year)
      : `${year}-${String(month).padStart(2, "0")}`;
  }
}
