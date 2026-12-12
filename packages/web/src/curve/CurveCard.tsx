import { formatMarketDate, type Term } from "@treasury-chest/common";
import { CircleAlert } from "lucide-react";
import { CurveChart } from "./CurveChart.tsx";
import { type CurveFailure, useLatestCurve } from "./useLatestCurve.ts";

interface CurveCardProps {
  selectedTerm: Term;
  onSelectTerm: (term: Term) => void;
}

const FAILURE_COPY: Record<CurveFailure, { title: string; body: string }> = {
  treasuryUnreachable: {
    title: "Couldn't reach the US Treasury feed",
    body: "There are no rates stored yet, and the first load needs an internet connection. Check your connection and try again.",
  },
  apiFailed: {
    title: "Couldn't load the latest curve",
    body: "The server didn't answer. Check that it's running and try again.",
  },
};

/** Today's yield curve; clicking a term selects it for the order ticket. */
export const CurveCard = ({ selectedTerm, onSelectTerm }: CurveCardProps) => {
  const state = useLatestCurve();

  return (
    <section className="min-w-0 rounded-card border border-line bg-card px-5 pt-5 pb-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-heading">
            Indicative yields
            {state.status === "ready" && (
              <>
                : as of{" "}
                <span className="font-mono font-medium tabular-nums">
                  {formatMarketDate(state.curve.asOf)}
                </span>{" "}
                close
              </>
            )}
          </h1>
          <p className="mt-1 text-[13px] text-muted">
            US Treasury par yield curve, published once per business day after
            the close.
          </p>
        </div>
      </div>

      {state.status === "loading" && (
        <div className="mt-4 flex aspect-[760/300] items-center justify-center rounded bg-divider text-[13px] text-muted">
          Loading the latest curve…
        </div>
      )}

      {state.status === "failed" && (
        <div className="mt-4 flex aspect-[760/300] flex-col items-center justify-center gap-2.5 rounded-card border border-dashed border-field p-6 text-center">
          <CircleAlert className="size-5 text-danger-fill" aria-hidden="true" />
          <p className="font-semibold text-heading">
            {FAILURE_COPY[state.failure].title}
          </p>
          <p className="max-w-[420px] text-[13px] text-muted">
            {FAILURE_COPY[state.failure].body}
          </p>
          <button
            type="button"
            onClick={state.retry}
            disabled={state.isRetrying}
            className="focus-ring mt-1 h-10 cursor-pointer rounded-control border border-action bg-action px-4 text-sm font-medium text-white hover:bg-action-hover disabled:cursor-not-allowed disabled:border-field disabled:bg-field disabled:text-muted"
          >
            {state.isRetrying ? "Retrying…" : "Retry"}
          </button>
        </div>
      )}

      {state.status === "ready" && (
        <>
          <div className="mt-4">
            <CurveChart
              curve={state.curve}
              selectedTerm={selectedTerm}
              onSelectTerm={onSelectTerm}
            />
          </div>
          <p className="mt-2 text-xs text-muted">
            Click a term on the curve to use it in your order.
          </p>
        </>
      )}
    </section>
  );
};
