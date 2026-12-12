import type {
  OrderStatus,
  PlaceOrderInput,
  Term,
} from "@treasury-chest/common";

/**
 * Rates older than this many business days and the desk stops taking orders;
 * 3 absorbs a holiday next to a weekend.
 */
export const MAX_RATE_AGE_BUSINESS_DAYS = 3;

/** An order as the user sees it: what `place` returns and `list` lists. */
export interface OrderSummary {
  id: string;
  term: Term;
  amountCents: number;
  yieldBps: number;
  status: OrderStatus;
  snapshotId: string;
  /** The market date of the snapshot that priced it. */
  asOf: string;
  createdAt: string;
  /** Computed on read from the stored amount, yield and term; never stored. */
  estimatedInterestCents: number;
}

export interface OrderService {
  /**
   * Prices the order from the latest snapshot and records it. A retry with the
   * same idempotency key returns the original order. Throws StaleQuoteError,
   * StaleRatesError, TermUnavailableError or IdempotencyMismatchError.
   */
  place(userId: string, input: PlaceOrderInput): OrderSummary;
  /** The user's orders, newest first. */
  list(userId: string): OrderSummary[];
}
