import { useQuery } from "@tanstack/react-query";
import {
  centsFromDollarText,
  estimatedInterest,
  formatBps,
  formatCents,
  formatDollarText,
  formatMarketDate,
  formatMonthDay,
  MAX_ORDER_CENTS,
  TERMS,
  type Term,
} from "@treasury-chest/common";
import { Check } from "lucide-react";
import { type FormEvent, useState } from "react";
import { FormError } from "../authForm.tsx";
import type { Curve } from "../curve/useLatestCurve.ts";
import { trpc } from "../trpc.ts";
import { type Order, type OrderDraft, usePlaceOrder } from "./usePlaceOrder.ts";

const DEFAULT_AMOUNT_TEXT = "5,000,000";
const SHORTCUT_DOLLARS = [1_000_000, 5_000_000, 10_000_000, 25_000_000];
// Pads each option's term so the yields line up in the mono select.
const TERM_COLUMN_WIDTH = 6;

const primaryButtonClass =
  "focus-ring flex cursor-pointer items-center justify-center gap-1 rounded-control border border-action bg-action px-4 font-medium text-white hover:bg-action-hover disabled:cursor-not-allowed disabled:border-field disabled:bg-field disabled:text-muted";
const secondaryButtonClass =
  "focus-ring cursor-pointer rounded-control border border-field bg-card px-3.5 font-medium text-body hover:bg-divider disabled:cursor-not-allowed disabled:text-muted";
const fieldClass =
  "focus-ring h-10 w-full rounded-control border border-field bg-card px-2.5 font-mono text-sm text-heading tabular-nums disabled:bg-divider disabled:text-muted";

interface OrderTicketProps {
  term: Term;
  onSelectTerm: (term: Term) => void;
  onPlaced: (order: Order) => void;
}

/** The "New order" card: term, amount, the indicative price, and Place order. */
export const OrderTicket = ({
  term,
  onSelectTerm,
  onPlaced,
}: OrderTicketProps) => {
  const curve = useQuery(trpc.curves.latest.queryOptions()).data ?? null;
  const [amountText, setAmountText] = useState(DEFAULT_AMOUNT_TEXT);
  const { place, dismiss, outcome, isPending } = usePlaceOrder({
    onPlaced,
  });

  // Changing the term clears the message line and closes the 409 panel. The
  // chart changes it too, so the change is noticed here, not in a handler.
  const [termShown, setTermShown] = useState(term);
  if (term !== termShown) {
    setTermShown(term);
    dismiss();
  }

  const amountCents = centsFromDollarText(amountText);
  const yieldBps = yieldFor(curve, term);
  const isOverMax = amountCents !== null && amountCents > MAX_ORDER_CENTS;
  const draft =
    curve && amountCents !== null && !isOverMax && yieldBps !== null
      ? {
          term,
          amountCents,
          snapshotId: curve.snapshotId,
          yieldBps,
          asOf: curve.asOf,
        }
      : null;
  const isLocked = !curve;
  const isConfirming = outcome?.kind === "staleQuote" && draft !== null;

  const editAmount = (text: string) => {
    setAmountText(formatDollarText(text));
    dismiss();
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draft && !isPending) {
      place(draft);
    }
  };

  return (
    <section className="flex h-full flex-col gap-4 rounded-card border border-line bg-card p-5">
      <h2 className="text-base font-semibold text-heading">New order</h2>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="order-term" className="text-[13px] font-medium">
            Term
          </label>
          <select
            id="order-term"
            value={term}
            onChange={(event) => onSelectTerm(event.target.value as Term)}
            disabled={isLocked}
            className={`${fieldClass} cursor-pointer`}
          >
            {TERMS.map((option) => (
              <option key={option} value={option}>
                {termOptionLabel(curve, option)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="order-amount" className="text-[13px] font-medium">
            Amount
          </label>
          <div className="relative">
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 font-mono text-muted"
            >
              $
            </span>
            <input
              id="order-amount"
              inputMode="numeric"
              autoComplete="off"
              placeholder={DEFAULT_AMOUNT_TEXT}
              value={amountText}
              onChange={(event) => editAmount(event.target.value)}
              disabled={isLocked}
              className={`${fieldClass} pl-6 text-right`}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SHORTCUT_DOLLARS.map((dollars) => (
              <button
                key={dollars}
                type="button"
                onClick={() => editAmount(String(dollars))}
                disabled={isLocked}
                className={`${secondaryButtonClass} h-7 px-2.5 font-mono text-xs`}
              >
                ${dollars / 1_000_000}M
              </button>
            ))}
          </div>
        </div>

        {/* The panel takes the quote's place, not a new row. The quote stays
            laid out underneath, invisible and inert, so the ticket never
            gets shorter and order history doesn't move. The panel states
            the new yield itself. */}
        <div className="grid">
          <div
            inert={isConfirming}
            className={`col-start-1 row-start-1 flex flex-col gap-4 ${isConfirming ? "invisible" : ""}`}
          >
            <Quote curve={curve} term={term} amountCents={amountCents} />
            <button
              type="submit"
              disabled={!draft || isPending}
              className={`${primaryButtonClass} h-11 w-full`}
            >
              {isPending ? "Placing order…" : "Place order"}
            </button>
          </div>
          {outcome?.kind === "staleQuote" && draft && (
            <StaleQuotePanel
              quoted={outcome.quoted}
              current={draft}
              onCancel={dismiss}
            />
          )}
        </div>
      </form>

      {/* Always laid out, tall enough for the longest message on two lines,
          so a message appearing or clearing never changes the ticket's
          height, and with it the curve card's. */}
      <div className="min-h-10">
        <TicketLine
          isLocked={isLocked}
          isOverMax={isOverMax}
          missingYieldTerm={curve && yieldBps === null ? term : null}
          outcome={outcome}
        />
      </div>
    </section>
  );
};

const Quote = ({
  curve,
  term,
  amountCents,
}: {
  curve: Curve | null;
  term: Term;
  amountCents: number | null;
}) => {
  const yieldBps = yieldFor(curve, term);
  const interestCents =
    yieldBps !== null && amountCents !== null
      ? estimatedInterest({ amountCents, yieldBps, term })
      : null;

  return (
    <div className="flex flex-col gap-2 border-t border-divider pt-3.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] text-muted">Indicative yield</span>
        <span className="font-mono text-[22px] font-medium text-heading tabular-nums">
          {yieldBps === null ? "—" : formatBps(yieldBps)}
        </span>
      </div>
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] text-muted">Estimated interest</span>
        <span className="font-mono text-[15px] text-heading tabular-nums">
          {interestCents === null ? "—" : formatCents(interestCents)}
        </span>
      </div>
      {curve && (
        <p className="text-xs text-muted">
          Simple interest over {term}, on the {formatMonthDay(curve.asOf)}{" "}
          close. Indicative, not a quote.
        </p>
      )}
    </div>
  );
};

/** In place of the quote and Place order after a 409: confirm at the new yield, or cancel. */
const StaleQuotePanel = ({
  quoted,
  current,
  onCancel,
}: {
  quoted: OrderDraft;
  current: OrderDraft;
  onCancel: () => void;
}) => (
  <div
    role="alert"
    className="col-start-1 row-start-1 flex flex-col gap-2.5 rounded-control bg-pending-soft p-3 text-pending-ink"
  >
    <p className="font-semibold">
      Rates updated: {current.term} is now {formatBps(current.yieldBps)}.
      Confirm?
    </p>
    <p className="text-[13px]">
      You saw {formatBps(quoted.yieldBps)} on the {formatMonthDay(quoted.asOf)}{" "}
      curve. The {formatMarketDate(current.asOf)} close{" "}
      {/* Same market date: Treasury revised the close the user saw. */}
      {quoted.asOf === current.asOf ? "was revised." : "just published."}
    </p>
    <div className="flex gap-2">
      {/* Submits the form, so Confirm goes through the same pending and success states. */}
      <button type="submit" className={`${primaryButtonClass} h-10`}>
        Confirm at {formatBps(current.yieldBps)}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className={`${secondaryButtonClass} h-10`}
      >
        Cancel
      </button>
    </div>
  </div>
);

/** The one message under the button: a form problem first, then the last submit's answer. */
const TicketLine = ({
  isLocked,
  isOverMax,
  missingYieldTerm,
  outcome,
}: {
  isLocked: boolean;
  isOverMax: boolean;
  missingYieldTerm: Term | null;
  outcome: ReturnType<typeof usePlaceOrder>["outcome"];
}) => {
  if (isLocked) {
    return (
      <p className="text-[13px] text-muted">
        Order entry opens once rates load.
      </p>
    );
  }
  if (isOverMax) {
    return <FormError>The most one order can be is $10,000,000,000.</FormError>;
  }
  if (missingYieldTerm) {
    return (
      <FormError>
        No published yield for {missingYieldTerm} on this date.
      </FormError>
    );
  }
  if (outcome?.kind === "failed") {
    return <FormError>{outcome.message}</FormError>;
  }
  if (outcome?.kind === "placed") {
    const { order } = outcome;
    return (
      <div
        role="status"
        className="flex items-start gap-2 text-[13px] text-selected-ink"
      >
        <Check size={16} className="mt-0.5 flex-none" aria-hidden />
        <span>
          Order placed: {order.term} · {formatCents(order.amountCents)} at{" "}
          {formatBps(order.yieldBps)}.
        </span>
      </div>
    );
  }
  return null;
};

const yieldFor = (curve: Curve | null, term: Term): number | null =>
  curve?.points.find((point) => point.term === term)?.yieldBps ?? null;

const termOptionLabel = (curve: Curve | null, term: Term): string => {
  const yieldBps = yieldFor(curve, term);
  const yieldText = yieldBps === null ? "no yield" : formatBps(yieldBps);
  // Plain spaces collapse inside an <option>; no-break spaces keep the column.
  return `${term.padEnd(TERM_COLUMN_WIDTH, " ")}${curve ? yieldText : ""}`;
};
