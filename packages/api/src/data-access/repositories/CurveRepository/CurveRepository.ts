import type { Term } from "@treasury-chest/common";

export interface CurvePoint {
  term: Term;
  yieldBps: number;
}

/** One stored snapshot and its points, in TERMS order, with missing terms omitted. */
export interface Curve {
  snapshotId: string;
  asOf: string;
  fetchedAt: string;
  source: string;
  points: CurvePoint[];
}

/**
 * Snapshots never change once written. "Newest" means the highest `asOf`,
 * then the highest `fetchedAt`.
 */
export interface CurveRepository {
  /** Writes the snapshot row and its points atomically. */
  insert(curve: Curve): Curve;
  latest(): Curve | null;
  /** The newest snapshot whose `asOf` is on or before `date` (YYYY-MM-DD). */
  onOrBefore(date: string): Curve | null;
  /** The newest snapshot for exactly this `asOf`; a revised day has several. */
  newestFor(asOf: string): Curve | null;
}
