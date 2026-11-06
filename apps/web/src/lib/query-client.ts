import { QueryClient } from "@tanstack/react-query";

/**
 * Shared TanStack Query client for server state.
 * - staleTime: data counts as fresh for 30s, so switching tabs does not refetch.
 * - gcTime: unused data stays cached for 5 min.
 * - Mutations invalidate their query keys explicitly instead of polling.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
