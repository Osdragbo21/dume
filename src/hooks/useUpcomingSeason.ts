import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { filterFamilyFriendlyItems, getFamilyFriendlyGenreNotIn } from '@/lib/contentFilter';
import { type NextAnimeSeasonInfo, getNextAnimeSeason } from '@/lib/date';
import { STALE_TIMES, mediaQueryKeys } from '@/lib/queryClient';
import { searchMedia } from '@/services/mediaService';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { MediaSummary } from '@/types/media';

export type UpcomingSeasonCategory = 'ALL' | 'ANIME' | 'DONGHUA';

export interface UseUpcomingSeasonOptions {
  category: UpcomingSeasonCategory;
  enabled: boolean;
  seasonOverride?: NextAnimeSeasonInfo;
  perPage?: number;
}

export function useUpcomingSeason({
  category,
  enabled,
  seasonOverride,
  perPage = 20,
}: UseUpcomingSeasonOptions) {
  const nextSeason = useMemo(() => seasonOverride ?? getNextAnimeSeason(), [seasonOverride]);
  const familyFriendly = usePreferencesStore((state) => state.familyFriendly);
  const genreNotIn = getFamilyFriendlyGenreNotIn(familyFriendly);

  const query = useInfiniteQuery({
    queryKey: mediaQueryKeys.upcomingSeason(
      nextSeason.season,
      nextSeason.year,
      category,
      familyFriendly,
    ),
    enabled,
    initialPageParam: 1,
    staleTime: STALE_TIMES.MEDIA_DETAIL,
    queryFn: ({ pageParam, signal }) =>
      searchMedia(
        {
          category,
          releaseStatus: 'NOT_YET_RELEASED',
          season: nextSeason.season,
          seasonYear: nextSeason.year,
          sort: ['POPULARITY_DESC'],
          genreNotIn,
          page: pageParam,
          perPage,
        },
        signal,
      ),
    getNextPageParam: (lastPage) =>
      lastPage.pageInfo.hasNextPage ? lastPage.pageInfo.currentPage + 1 : undefined,
  });

  const items = useMemo<MediaSummary[]>(() => {
    const pages = query.data?.pages ?? [];
    const seenKeys = new Set<string>();
    const flattened: MediaSummary[] = [];

    for (const page of pages) {
      for (const item of page.items) {
        if (item.category === 'MANGA') {
          continue;
        }
        if (!seenKeys.has(item.key)) {
          seenKeys.add(item.key);
          flattened.push(item);
        }
      }
    }

    return filterFamilyFriendlyItems(flattened, familyFriendly);
  }, [query.data, familyFriendly]);

  return {
    nextSeason,
    items,
    totalCount: query.data?.pages[0]?.pageInfo.total ?? 0,
    hasNextPage: Boolean(query.hasNextPage),
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
    refetch: query.refetch,
  };
}
