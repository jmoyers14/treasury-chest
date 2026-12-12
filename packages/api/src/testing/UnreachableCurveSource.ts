import type {
  CurveDay,
  CurveSource,
} from "../integrations/CurveSource/CurveSource.ts";

/** A curve source whose every fetch fails, as when Treasury can't be reached. */
export class UnreachableCurveSource implements CurveSource {
  readonly name = "treasury_par_daily";

  fetchYear(): Promise<CurveDay[]> {
    return Promise.reject(new TypeError("fetch failed"));
  }

  fetchMonth(): Promise<CurveDay[]> {
    return Promise.reject(new TypeError("fetch failed"));
  }
}
