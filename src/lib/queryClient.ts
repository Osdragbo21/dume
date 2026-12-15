import { QueryClient } from '@tanstack/react-query';

/**
 * Shared TanStack Query client.
 * `refetchOnWindowFocus` is disabled by default to avoid redundant API bursts.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 1000 * 60 * 10,
    },
  },
});
