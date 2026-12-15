import { useQuery } from '@tanstack/react-query';
import { STALE_TIMES, mediaQueryKeys } from '@/lib/queryClient';
import { getGeneralNewsFeed } from '@/services/mediaService';
import type { GeneralNewsFeedResult } from '@/types/news';

/**
 * Loads general anime, donghua, and manga news cached for 1 hour in TanStack Query + IndexedDB.
 */
export function useGeneralNewsFeed() {
  return useQuery<GeneralNewsFeedResult>({
    queryKey: mediaQueryKeys.generalNews(),
    staleTime: STALE_TIMES.GENERAL_NEWS,
    queryFn: ({ signal }) => getGeneralNewsFeed(signal),
  });
}
