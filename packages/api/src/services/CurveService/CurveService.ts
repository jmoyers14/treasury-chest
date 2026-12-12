import type { Curve } from "../../data-access/repositories/CurveRepository/CurveRepository.ts";

export interface CurveService {
  /** The curve the desk prices against; null until the first ingestion succeeds. */
  latest(): Curve | null;
  /** The newest curve on or before `date` (YYYY-MM-DD), for overlays such as "1 year ago". */
  onOrBefore(date: string): Curve | null;
}
