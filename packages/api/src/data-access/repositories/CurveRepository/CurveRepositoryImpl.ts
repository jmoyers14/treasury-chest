import { TERMS, type Term } from "@treasury-chest/common";
import { inject, injectable } from "tsyringe";
import type { Database } from "../../Database.ts";
import { DATABASE_TOKEN, TRANSACTION_TOKEN } from "../../tokens.ts";
import type { Transaction } from "../../Transaction/Transaction.ts";
import type { Curve, CurvePoint, CurveRepository } from "./CurveRepository.ts";

interface SnapshotRow {
  id: string;
  as_of: string;
  fetched_at: string;
  source: string;
}

interface PointRow {
  term: Term;
  yield_bps: number;
}

// rowid breaks a fetched_at tie (two runs in the same millisecond), so the
// later insert is still the newest.
const NEWEST_FIRST = "ORDER BY as_of DESC, fetched_at DESC, rowid DESC LIMIT 1";

@injectable()
export class CurveRepositoryImpl implements CurveRepository {
  constructor(
    @inject(DATABASE_TOKEN) private readonly db: Database,
    @inject(TRANSACTION_TOKEN) private readonly transaction: Transaction,
  ) {}

  insert(curve: Curve): Curve {
    const insertSnapshot = this.db.prepare(
      "INSERT INTO curve_snapshots (id, as_of, fetched_at, source) VALUES (?, ?, ?, ?)",
    );
    const insertPoint = this.db.prepare(
      "INSERT INTO curve_points (snapshot_id, term, yield_bps) VALUES (?, ?, ?)",
    );
    // Never a half-written curve. Through Transaction, like every other
    // transaction; inside a service's transaction.run it becomes a savepoint.
    this.transaction.run(() => {
      insertSnapshot.run(
        curve.snapshotId,
        curve.asOf,
        curve.fetchedAt,
        curve.source,
      );
      for (const point of curve.points) {
        insertPoint.run(curve.snapshotId, point.term, point.yieldBps);
      }
    });
    return { ...curve, points: inTermsOrder(curve.points) };
  }

  latest(): Curve | null {
    const row = this.db
      .prepare<[], SnapshotRow>(`SELECT * FROM curve_snapshots ${NEWEST_FIRST}`)
      .get();
    return row ? this.buildCurve(row) : null;
  }

  onOrBefore(date: string): Curve | null {
    const row = this.db
      .prepare<[string], SnapshotRow>(
        `SELECT * FROM curve_snapshots WHERE as_of <= ? ${NEWEST_FIRST}`,
      )
      .get(date);
    return row ? this.buildCurve(row) : null;
  }

  newestFor(asOf: string): Curve | null {
    const row = this.db
      .prepare<[string], SnapshotRow>(
        `SELECT * FROM curve_snapshots WHERE as_of = ? ${NEWEST_FIRST}`,
      )
      .get(asOf);
    return row ? this.buildCurve(row) : null;
  }

  private buildCurve(row: SnapshotRow): Curve {
    const pointRows = this.db
      .prepare<[string], PointRow>(
        "SELECT term, yield_bps FROM curve_points WHERE snapshot_id = ?",
      )
      .all(row.id);
    return {
      snapshotId: row.id,
      asOf: row.as_of,
      fetchedAt: row.fetched_at,
      source: row.source,
      points: inTermsOrder(
        pointRows.map(({ term, yield_bps }) => ({ term, yieldBps: yield_bps })),
      ),
    };
  }
}

const inTermsOrder = (points: CurvePoint[]): CurvePoint[] =>
  [...points].sort((a, b) => TERMS.indexOf(a.term) - TERMS.indexOf(b.term));
