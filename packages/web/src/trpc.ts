import {
  MutationCache,
  matchMutation,
  matchQuery,
  QueryCache,
  QueryClient,
} from "@tanstack/react-query";
import type { AppRouter } from "@treasury-chest/api";
import { createTRPCClient, httpBatchLink, TRPCClientError } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";

const MAX_RETRIES = 3;

export const isUnauthorized = (error: unknown): boolean =>
  error instanceof TRPCClientError && error.data?.code === "UNAUTHORIZED";

/** The domain error's name the API sends as `data.reason`, or null for any other failure. */
export const reasonOf = (error: unknown): string | null =>
  error instanceof TRPCClientError ? (error.data?.reason ?? null) : null;

/**
 * Drops every cached query but `auth.me`, then refetches `auth.me`. With the
 * cookie gone it fails UNAUTHORIZED and App shows Sign in. Keeping `auth.me`
 * mounted (rather than clearing it) is what makes App re-render.
 */
export const endSession = (): void => {
  const meFilter = trpc.auth.me.queryFilter();
  queryClient.removeQueries({
    predicate: (query) => !matchQuery(meFilter, query),
  });
  void queryClient.invalidateQueries(meFilter);
};

export const queryClient = new QueryClient({
  // UNAUTHORIZED from any call means the session expired: go to Sign in.
  // auth.me and auth.login are skipped: their UNAUTHORIZED is the signed-out
  // state itself, and handling it here would loop.
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (
        isUnauthorized(error) &&
        !matchQuery(trpc.auth.me.queryFilter(), query)
      ) {
        endSession();
      }
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      const loginFilter = { mutationKey: trpc.auth.login.mutationKey() };
      if (isUnauthorized(error) && !matchMutation(loginFilter, mutation)) {
        endSession();
      }
    },
  }),
  defaultOptions: {
    queries: {
      // Retrying UNAUTHORIZED can't succeed and would hold the blank load screen.
      retry: (failureCount, error) =>
        !isUnauthorized(error) && failureCount < MAX_RETRIES,
    },
  },
});

const trpcClient = createTRPCClient<AppRouter>({
  links: [httpBatchLink({ url: "/trpc" })],
});

export const trpc = createTRPCOptionsProxy<AppRouter>({
  client: trpcClient,
  queryClient,
});
