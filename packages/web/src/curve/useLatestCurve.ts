import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AppRouter } from "@treasury-chest/api";
import type { inferRouterOutputs } from "@trpc/server";
import { useEffect, useRef } from "react";
import { trpc } from "../trpc.ts";

export type Curve = NonNullable<
  inferRouterOutputs<AppRouter>["curves"]["latest"]
>;

/** Why there is no curve to show: Treasury couldn't be reached, or our own API failed. */
export type CurveFailure = "treasuryUnreachable" | "apiFailed";

export type LatestCurveState =
  | { status: "loading" }
  | { status: "ready"; curve: Curve }
  | {
      status: "failed";
      failure: CurveFailure;
      retry: () => void;
      isRetrying: boolean;
    };

/**
 * The latest curve, with first-run handling: an empty database usually means
 * the startup ingestion is still fetching, so a null curve triggers one
 * curves.refresh (which joins that run) before it counts as a failure.
 */
export const useLatestCurve = (): LatestCurveState => {
  const queryClient = useQueryClient();
  const latest = useQuery(trpc.curves.latest.queryOptions());
  // Returning the refetch keeps the mutation pending until the new curve has
  // arrived, so there's no flash of the failed state in between.
  const refreshThenRefetch = trpc.curves.refresh.mutationOptions({
    onSettled: () =>
      queryClient.invalidateQueries(trpc.curves.latest.queryFilter()),
  });
  const firstRun = useMutation(refreshThenRefetch);
  const retry = useMutation(refreshThenRefetch);
  const hasStartedFirstRun = useRef(false);

  const isEmpty = latest.data === null;
  useEffect(() => {
    if (!isEmpty || hasStartedFirstRun.current) {
      return;
    }
    hasStartedFirstRun.current = true;
    firstRun.mutate();
  }, [isEmpty, firstRun.mutate]);

  if (latest.data) {
    return { status: "ready", curve: latest.data };
  }
  const isWaitingForFirstRun =
    isEmpty && (firstRun.isIdle || firstRun.isPending);
  if (latest.isPending || isWaitingForFirstRun) {
    return { status: "loading" };
  }

  const lastRefresh = retry.isIdle ? firstRun : retry;
  const refreshReason = lastRefresh.error?.data?.reason;
  // A refresh that succeeded but stored nothing still means Treasury had no
  // curve for us, so only an error that isn't Treasury's is the API's fault.
  const isApiFailure =
    latest.isError ||
    (lastRefresh.isError && refreshReason !== "TreasuryUnavailableError");
  return {
    status: "failed",
    failure: isApiFailure ? "apiFailed" : "treasuryUnreachable",
    retry: () => retry.mutate(),
    isRetrying: retry.isPending,
  };
};
