import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AppRouter } from "@treasury-chest/api";
import type { Term } from "@treasury-chest/common";
import type { inferRouterOutputs } from "@trpc/server";
import { useRef, useState } from "react";
import { reasonOf, trpc } from "../trpc.ts";

export type Order = inferRouterOutputs<AppRouter>["orders"]["place"];

/** What the form showed when the user submitted. */
export interface OrderDraft {
  term: Term;
  amountCents: number;
  snapshotId: string;
  yieldBps: number;
  asOf: string;
}

/** The answer to the last submit, shown under the ticket's button. */
export type PlaceOutcome =
  | { kind: "placed"; order: Order }
  /** The curve moved; `quoted` is what the user saw before it did. */
  | { kind: "staleQuote"; quoted: OrderDraft }
  | { kind: "failed"; message: string };

const MAX_AUTOMATIC_RETRIES = 2;

/** An idempotency key and the order it was made for. */
interface KeyedOrder {
  term: Term;
  amountCents: number;
  idempotencyKey: string;
}

/**
 * `orders.place` with the client half of idempotency (docs/architecture.md §
 * Order flow): one key per order the user means to place, kept across
 * automatic retries and a manual retry after a failure, replaced when the
 * term or amount changes or after a stale quote, and cleared after a success.
 * The key remembers the term and amount it was made for, so a submit with
 * different ones gets a new key without the form reporting each edit.
 */
export const usePlaceOrder = ({
  onPlaced,
}: {
  onPlaced: (order: Order) => void;
}) => {
  const queryClient = useQueryClient();
  const keyed = useRef<KeyedOrder | null>(null);
  const [outcome, setOutcome] = useState<PlaceOutcome | null>(null);
  const placeOrder = useMutation(
    trpc.orders.place.mutationOptions({
      // Only when no answer came back: the request may or may not have
      // landed, and the same key makes a second try safe either way.
      retry: (failureCount, error) =>
        !error.data && failureCount < MAX_AUTOMATIC_RETRIES,
      onSuccess: () =>
        queryClient.invalidateQueries(trpc.orders.list.queryFilter()),
    }),
  );

  const place = (draft: OrderDraft) => {
    const idempotencyKey = keyFor(keyed.current, draft);
    keyed.current = {
      term: draft.term,
      amountCents: draft.amountCents,
      idempotencyKey,
    };
    setOutcome(null);
    placeOrder.mutate(
      {
        term: draft.term,
        amountCents: draft.amountCents,
        snapshotId: draft.snapshotId,
        idempotencyKey,
      },
      {
        onSuccess: (order) => {
          keyed.current = null;
          setOutcome({ kind: "placed", order });
          onPlaced(order);
        },
        onError: (error) => {
          if (reasonOf(error) !== "StaleQuoteError") {
            setOutcome(failureFor(reasonOf(error), draft.term));
            return;
          }
          const latest = error.data?.curve ?? null;
          // One source for the chart, the title and the ticket's yield.
          queryClient.setQueryData(trpc.curves.latest.queryKey(), latest);
          // Confirming places it against a new snapshot: a new order.
          keyed.current = null;
          const hasYield = latest?.points.some(
            (point) => point.term === draft.term,
          );
          // Without a yield there's nothing to confirm: the ticket's own
          // "No published yield" line takes over.
          setOutcome(hasYield ? { kind: "staleQuote", quoted: draft } : null);
        },
      },
    );
  };

  return {
    place,
    dismiss: () => setOutcome(null),
    outcome,
    isPending: placeOrder.isPending,
  };
};

const keyFor = (keyed: KeyedOrder | null, draft: OrderDraft): string =>
  keyed?.term === draft.term && keyed.amountCents === draft.amountCents
    ? keyed.idempotencyKey
    : crypto.randomUUID();

const failureFor = (reason: string | null, term: Term): PlaceOutcome => {
  if (reason === "StaleRatesError") {
    return {
      kind: "failed",
      message: "Rates are more than 3 business days old.",
    };
  }
  if (reason === "TermUnavailableError") {
    return {
      kind: "failed",
      message: `No published yield for ${term} on this date.`,
    };
  }
  return { kind: "failed", message: "Couldn't place the order. Try again." };
};
