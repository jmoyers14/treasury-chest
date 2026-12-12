import type { Term } from "@treasury-chest/common";

/** An idempotency key and the order it was made for. */
export interface KeyedOrder {
  term: Term;
  amountCents: number;
  idempotencyKey: string;
}

/**
 * The key to submit `order` with: the previous one when it was made for the
 * same term and amount (a retry of the same order), otherwise a new one.
 */
export const keyedOrderFor = (
  previous: KeyedOrder | null,
  { term, amountCents }: { term: Term; amountCents: number },
): KeyedOrder => {
  const isSameOrder =
    previous?.term === term && previous.amountCents === amountCents;
  if (previous && isSameOrder) {
    return previous;
  }
  return { term, amountCents, idempotencyKey: crypto.randomUUID() };
};
