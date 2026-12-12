import type { Curve } from "../../data-access/repositories/CurveRepository/CurveRepository.ts";

export interface CurveService {
  /** The curve the desk prices against; null until the first ingestion succeeds. */
  latest(): Curve | null;
  /** The newest curve on or before `date` (YYYY-MM-DD); a weekend or holiday gives the last day Treasury published before it. */
  onOrBefore(date: string): Curve | null;
}
