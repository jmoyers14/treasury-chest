import { formatMarketDate, type Term } from "@treasury-chest/common";
import { CircleAlert } from "lucide-react";
import { CurveChart, type OverlayLine } from "./CurveChart.tsx";
import { type CurveFailure, useLatestCurve } from "./useLatestCurve.ts";
import { type Overlay, useOverlays } from "./useOverlays.ts";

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
  const overlays = useOverlays(
    state.status === "ready" ? state.curve.asOf : null,
  );
  const overlayLines = overlays.flatMap((overlay): OverlayLine[] =>
    overlay.state.status === "shown"
      ? [{ ...overlay, curve: overlay.state.curve }]
      : [],
  );

  return (
    <section className="flex h-full min-w-0 flex-col rounded-card border border-line bg-card px-5 pt-5 pb-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-heading">
            Indicative yields
            {state.status === "ready" && (
              <>: as of {formatMarketDate(state.curve.asOf)} close</>
            )}
          </h1>
          <p className="mt-1 text-[13px] text-muted">
            US Treasury par yield curve, published once per business day after
            the close.
          </p>
        </div>
        {state.status === "ready" && <OverlayToggles overlays={overlays} />}
      </div>

      {state.status === "loading" && (
        <div className="mt-4 flex aspect-[760/300] grow items-center justify-center rounded bg-divider text-[13px] text-muted">
          Loading the latest curve…
        </div>
      )}

      {state.status === "failed" && (
        <div className="mt-4 flex aspect-[760/300] grow flex-col items-center justify-center gap-2.5 rounded-card border border-dashed border-field p-6 text-center">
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
          <div className="mt-4 flex grow flex-col">
            <CurveChart
              curve={state.curve}
              overlays={overlayLines}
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

const OverlayToggles = ({ overlays }: { overlays: Overlay[] }) => (
  <fieldset className="flex flex-col items-start gap-1">
    <legend className="sr-only">Compare with</legend>
    {overlays.map((overlay) => (
      <label
        key={overlay.id}
        className="flex cursor-pointer items-center gap-2 text-[13px] text-body"
      >
        <input
          type="checkbox"
          checked={overlay.isChecked}
          onChange={overlay.toggle}
          className="focus-ring size-4 cursor-pointer accent-action"
        />
        <svg width="22" height="2" aria-hidden="true" className="flex-none">
          <line
            x1="0"
            y1="1"
            x2="22"
            y2="1"
            stroke="var(--color-series-compare)"
            strokeWidth="2"
            strokeDasharray={overlay.strokeDasharray}
          />
        </svg>
        {overlay.label}
      </label>
    ))}
    {overlays.map((overlay) => (
      <OverlayNote key={overlay.id} overlay={overlay} />
    ))}
  </fieldset>
);

const OverlayNote = ({ overlay }: { overlay: Overlay }) => {
  if (overlay.state.status === "missing") {
    return (
      <p className="text-xs text-muted">No stored curve for {overlay.label}.</p>
    );
  }
  if (overlay.state.status === "failed") {
    return (
      <p className="text-xs text-muted">
        Couldn't load the curve for {overlay.label}.
      </p>
    );
  }
  return null;
};
