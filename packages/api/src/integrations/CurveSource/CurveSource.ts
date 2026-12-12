import type { Term } from "@treasury-chest/common";

/** One market day as the source published it, before validation. */
export interface CurveDay {
  asOf: string;
  points: { term: Term; yieldBps: number }[];
}

/** The outside world's yield curves. Ingestion is its only caller, and never inside a transaction. */
export interface CurveSource {
  /** Stored on each snapshot as its `source`. */
  readonly name: string;
  fetchYear(year: number): Promise<CurveDay[]>;
  fetchMonth(year: number, month: number): Promise<CurveDay[]>;
}
