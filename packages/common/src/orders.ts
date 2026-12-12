import { z } from "zod";
import { TERMS, type Term, yearsFor } from "./terms.ts";

const CENTS_PER_DOLLAR = 100;
const BPS_PER_UNIT = 10_000;

/** $10B: the most one order can be. */
export const MAX_ORDER_CENTS = 10_000_000_000 * CENTS_PER_DOLLAR;

export const ORDER_STATUSES = ["submitted", "filled", "cancelled"] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * `orders.place`'s input. There is no yield and no user id: the server prices
 * the order from the snapshot and takes the user from the session. Strict, so
 * a client that sends either is rejected rather than silently ignored.
 */
export const placeOrderInput = z.strictObject({
  term: z.enum(TERMS),
  amountCents: z.number().int().positive().max(MAX_ORDER_CENTS),
  snapshotId: z.uuid(),
  idempotencyKey: z.uuid(),
});

export type PlaceOrderInput = z.infer<typeof placeOrderInput>;

export interface InterestTerms {
  amountCents: number;
  yieldBps: number;
  term: Term;
}

/**
 * Simple interest in cents over the term, rounded once at the end. Labeled
 * "estimated": bills sell at a discount and notes pay coupons.
 */
export const estimatedInterest = ({
  amountCents,
  yieldBps,
  term,
}: InterestTerms): number =>
  Math.round(((amountCents * yieldBps) / BPS_PER_UNIT) * yearsFor(term));

/**
 * Whole dollars typed into the amount field, in cents; null for no amount
 * (empty, zero, or no digits). Separators and other non-digits are ignored.
 */
export const centsFromDollarText = (text: string): number | null => {
  const digits = text.replace(/\D/g, "");
  const dollars = Number(digits);
  if (!digits || dollars === 0) {
    return null;
  }
  return dollars * CENTS_PER_DOLLAR;
};
