import { formatBps, TERMS, type Term } from "@treasury-chest/common";
import {
  CartesianGrid,
  DefaultZIndexes,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { type SVGProps, useState } from "react";
import type { Curve } from "./useLatestCurve.ts";
import type { OverlayDefinition, OverlayId } from "./useOverlays.ts";
import { yieldAxisFor } from "./yieldAxis.ts";

// Fixed pixel margins let the term buttons sit exactly over the plot area at
// any width: Recharts lays the plot out inside these same numbers.
const MARGIN = { top: 16, right: 16, bottom: 0, left: 0 };
const Y_AXIS_WIDTH = 52;
const X_AXIS_HEIGHT = 32;

// Below this width the 14 term labels would touch, so they're angled. Each
// stays centered on its term's band, so the click columns still line up.
const NARROW_CHART_PX = 450;
const ANGLED_X_AXIS_HEIGHT = 40;
const ANGLED_LABEL_DEGREES = -40;

// The selected yield's label sits this far above its dot, and may reach this
// far into the top margin before it flips below the dot instead.
const LABEL_WIDTH = 56;
const LABEL_HEIGHT = 22;
const LABEL_RISE = 34;
const LABEL_OVERHANG = 14;

const AXIS_FONT = { fontSize: 11, fontFamily: "var(--font-mono)" };

/** A comparison curve drawn under today's. */
export interface OverlayLine extends OverlayDefinition {
  curve: Curve;
}

interface CurveChartProps {
  curve: Curve;
  overlays: OverlayLine[];
  selectedTerm: Term;
  onSelectTerm: (term: Term) => void;
}

/**
 * One term's yields: today's under `yieldBps`, each overlay's under its id.
 * Null for a term a day didn't publish, so that line breaks there.
 */
type ChartRow = { term: Term; yieldBps: number | null } & Partial<
  Record<OverlayId, number | null>
>;

export const CurveChart = ({
  curve,
  overlays,
  selectedTerm,
  onSelectTerm,
}: CurveChartProps) => {
  const rows = rowsFor(curve, overlays);
  const { domainBps, ticksBps } = yieldAxisFor(
    [curve, ...overlays.map((overlay) => overlay.curve)].flatMap((shown) =>
      shown.points.map((point) => point.yieldBps),
    ),
  );
  const selectedYieldBps =
    rows.find((row) => row.term === selectedTerm)?.yieldBps ?? null;
  const [chartWidthPx, setChartWidthPx] = useState<number | null>(null);
  const isAngled = chartWidthPx !== null && chartWidthPx < NARROW_CHART_PX;
  const xAxisHeight = isAngled ? ANGLED_X_AXIS_HEIGHT : X_AXIS_HEIGHT;

  return (
    // The 760:300 box is the chart's natural height; it grows past that to
    // fill a card stretched to the order ticket's height. Recharts fills the
    // box rather than sizing it, so the two can't fight.
    <div className="relative aspect-[760/300] min-h-[200px] grow">
      <div className="absolute inset-0">
        <ResponsiveContainer
          width="100%"
          height="100%"
          onResize={(width) => setChartWidthPx(width)}
        >
          <LineChart data={rows} margin={MARGIN} accessibilityLayer={false}>
            <CartesianGrid
              vertical={false}
              stroke="var(--color-series-grid)"
              horizontalValues={ticksBps}
            />
            <XAxis
              dataKey="term"
              scale="band"
              interval={0}
              height={xAxisHeight}
              axisLine={false}
              tickLine={false}
              tick={(props: TermTickProps) => (
                <TermTick
                  {...props}
                  selectedTerm={selectedTerm}
                  isAngled={isAngled}
                />
              )}
            />
            <YAxis
              type="number"
              domain={domainBps}
              ticks={ticksBps}
              interval={0}
              tickFormatter={formatBps}
              width={Y_AXIS_WIDTH}
              axisLine={false}
              tickLine={false}
              tick={{ ...AXIS_FONT, fill: "var(--color-series-axis)" }}
            />
            <ReferenceLine
              x={selectedTerm}
              stroke="var(--color-primary-200)"
              strokeWidth={1}
            />
            {overlays.map((overlay) => (
              <Line
                key={overlay.id}
                dataKey={overlay.id}
                connectNulls={false}
                stroke="var(--color-series-compare)"
                strokeWidth={1.5}
                strokeDasharray={overlay.strokeDasharray}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            ))}
            <Line
              dataKey="yieldBps"
              connectNulls={false}
              stroke="var(--color-series-current)"
              strokeWidth={2.5}
              strokeLinejoin="round"
              dot={{
                r: 3,
                fill: "var(--color-series-current)",
                stroke: "var(--color-series-current)",
                strokeWidth: 2,
              }}
              activeDot={false}
              isAnimationActive={false}
            />
            {selectedYieldBps !== null && (
              <ReferenceDot
                x={selectedTerm}
                y={selectedYieldBps}
                zIndex={DefaultZIndexes.activeDot}
                shape={(props: MarkerProps) => (
                  <SelectedMarker {...props} yieldBps={selectedYieldBps} />
                )}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div
        className="absolute grid grid-cols-14"
        style={{
          top: 0,
          bottom: xAxisHeight + MARGIN.bottom,
          left: MARGIN.left + Y_AXIS_WIDTH,
          right: MARGIN.right,
        }}
      >
        {rows.map((row) => (
          <button
            key={row.term}
            type="button"
            aria-label={`${row.term} ${row.yieldBps === null ? "no yield" : formatBps(row.yieldBps)}`}
            aria-pressed={row.term === selectedTerm}
            onClick={() => onSelectTerm(row.term)}
            className="focus-ring cursor-pointer rounded hover:bg-primary-500/6"
          />
        ))}
      </div>
    </div>
  );
};

const rowsFor = (curve: Curve, overlays: OverlayLine[]): ChartRow[] =>
  TERMS.map((term) => {
    const row: ChartRow = { term, yieldBps: yieldOn(curve, term) };
    for (const overlay of overlays) {
      row[overlay.id] = yieldOn(overlay.curve, term);
    }
    return row;
  });

const yieldOn = (curve: Curve, term: Term): number | null =>
  curve.points.find((point) => point.term === term)?.yieldBps ?? null;

interface TermTickProps {
  x?: number | string;
  y?: number | string;
  payload?: { value: string };
}

const TermTick = ({
  x = 0,
  y = 0,
  payload,
  selectedTerm,
  isAngled,
}: TermTickProps & { selectedTerm: Term; isAngled: boolean }) => {
  const isSelected = payload?.value === selectedTerm;
  // Angled labels end at the band's center, so each still sits under its
  // own click column.
  const placement: SVGProps<SVGTextElement> = isAngled
    ? {
        dy: 10,
        textAnchor: "end",
        transform: `rotate(${ANGLED_LABEL_DEGREES} ${x} ${Number(y) + 6})`,
      }
    : { dy: 14, textAnchor: "middle" };
  return (
    <text
      x={x}
      y={y}
      {...placement}
      {...AXIS_FONT}
      fill={
        isSelected ? "var(--color-selected-ink)" : "var(--color-series-axis)"
      }
      fontWeight={isSelected ? 600 : 400}
    >
      {payload?.value}
    </text>
  );
};

interface MarkerProps {
  cx?: number;
  cy?: number;
}

const SelectedMarker = ({
  cx = 0,
  cy = 0,
  yieldBps,
}: MarkerProps & { yieldBps: number }) => {
  const labelTop =
    cy - LABEL_RISE >= MARGIN.top - LABEL_OVERHANG
      ? cy - LABEL_RISE
      : cy + LABEL_RISE - LABEL_HEIGHT;
  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={5.5}
        fill="var(--color-white)"
        stroke="var(--color-series-current)"
        strokeWidth={2}
      />
      <rect
        x={cx - LABEL_WIDTH / 2}
        y={labelTop}
        width={LABEL_WIDTH}
        height={LABEL_HEIGHT}
        rx={4}
        fill="var(--color-selected-ink)"
      />
      <text
        x={cx}
        y={labelTop + 15}
        textAnchor="middle"
        fontSize={12}
        fontFamily="var(--font-mono)"
        fontWeight={500}
        fill="var(--color-white)"
      >
        {formatBps(yieldBps)}
      </text>
    </g>
  );
};
