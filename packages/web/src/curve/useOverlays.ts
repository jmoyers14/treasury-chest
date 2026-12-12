import { skipToken, useQueries } from "@tanstack/react-query";
import { dateMonthsBefore } from "@treasury-chest/common";
import { useState } from "react";
import { trpc } from "../trpc.ts";
import type { Curve } from "./useLatestCurve.ts";

export type OverlayId = "monthAgo" | "yearAgo";

export interface OverlayDefinition {
  id: OverlayId;
  label: string;
  monthsBack: number;
  /** SVG dash pattern; the two overlays share a color, so the dash tells them apart. */
  strokeDasharray: string;
}

export const OVERLAYS: OverlayDefinition[] = [
  {
    id: "monthAgo",
    label: "1 month ago",
    monthsBack: 1,
    strokeDasharray: "6 4",
  },
  {
    id: "yearAgo",
    label: "1 year ago",
    monthsBack: 12,
    strokeDasharray: "2 4",
  },
];

export type OverlayState =
  | { status: "hidden" | "loading" | "missing" | "failed" }
  | { status: "shown"; curve: Curve };

export interface Overlay extends OverlayDefinition {
  isChecked: boolean;
  state: OverlayState;
  toggle: () => void;
}

/**
 * The 1 month and 1 year ago comparison curves for the curve dated `asOf`:
 * each is fetched only once its box is checked, and refetched when `asOf`
 * moves. Null `asOf` (no curve on screen) fetches nothing.
 */
export const useOverlays = (asOf: string | null): Overlay[] => {
  const [checkedIds, setCheckedIds] = useState<OverlayId[]>([]);
  const results = useQueries({
    queries: OVERLAYS.map((overlay) =>
      trpc.curves.onOrBefore.queryOptions(
        asOf && checkedIds.includes(overlay.id)
          ? { date: dateMonthsBefore(asOf, overlay.monthsBack) }
          : skipToken,
      ),
    ),
  });

  return OVERLAYS.map((overlay, index) => {
    const isChecked = checkedIds.includes(overlay.id);
    const result = results[index];
    const toggle = () =>
      setCheckedIds((ids) =>
        ids.includes(overlay.id)
          ? ids.filter((id) => id !== overlay.id)
          : [...ids, overlay.id],
      );
    return { ...overlay, isChecked, toggle, state: stateOf(isChecked, result) };
  });
};

const stateOf = (
  isChecked: boolean,
  result: { data?: Curve | null; isError: boolean } | undefined,
): OverlayState => {
  if (!isChecked || !result) {
    return { status: "hidden" };
  }
  if (result.data) {
    return { status: "shown", curve: result.data };
  }
  if (result.data === null) {
    return { status: "missing" };
  }
  return { status: result.isError ? "failed" : "loading" };
};
