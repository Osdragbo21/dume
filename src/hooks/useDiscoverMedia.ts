import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { filterFamilyFriendlyItems, getFamilyFriendlyGenreNotIn } from '@/lib/contentFilter';
import { STALE_TIMES, mediaQueryKeys } from '@/lib/queryClient';
import { getStudioMedia, getTrendingMedia, searchMedia } from '@/services/mediaService';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type {
  MediaCategory,
  MediaReleaseStatus,
  MediaSort,
  MediaSummary,
  StudioMediaResult,
} from '@/types/media';

export const DEFAULT_DISCOVER_PER_PAGE = 20;

export interface DiscoverMediaFilters {
  search?: string;
  category: MediaCategory | 'ALL';
  genre?: string;
  releaseStatus?: MediaReleaseStatus;
  sort: MediaSort;
  studioId?: number | null;
  perPage?: number;
}

function isStudioResult(page: unknown): page is StudioMediaResult {
  return typeof page === 'object' && page !== null && 'studio' in page;
}

export function useDiscoverMedia(filters: DiscoverMediaFilters) {
  const normalizedSearch = filters.search?.trim() || undefined;
  const normalizedGenre = filters.genre?.trim() || undefined;
  const perPage = filters.perPage ?? DEFAULT_DISCOVER_PER_PAGE;
  const studioId =
    typeof filters.studioId === 'number' &&
    Number.isInteger(filters.studioId) &&
    filters.studioId > 0
      ? filters.studioId
      : null;

  const familyFriendly = usePreferencesStore((state) => state.familyFriendly);
  const genreNotIn = getFamilyFriendlyGenreNotIn(familyFriendly);

  const query = useInfiniteQuery({
    queryKey:
      studioId !== null
        ? mediaQueryKeys.studio(studioId, familyFriendly)
        : mediaQueryKeys.discover({
            search: normalizedSearch,
            category: filters.category,
            genre: normalizedGenre,
            genreNotIn,
            releaseStatus: filters.releaseStatus,
            sort: [filters.sort],
            perPage,
          }),
    initialPageParam: 1,
    staleTime: STALE_TIMES.SEARCH,
    queryFn: ({ pageParam, signal }) => {
      if (studioId !== null) {
        return getStudioMedia(
          {
            studioId,
            page: pageParam,
            perPage,
          },
          signal,
        );
      }

      const isPureTrending =
        !normalizedSearch &&
        !normalizedGenre &&
        !filters.releaseStatus &&
        filters.sort === 'TRENDING_DESC';

      if (isPureTrending) {
        return getTrendingMedia(
          {
            category: filters.category,
            genreNotIn,
            page: pageParam,
            perPage,
          },
          signal,
        );
      }

      return searchMedia(
        {
          search: normalizedSearch,
          category: filters.category,
          genre: normalizedGenre,
          genreNotIn,
          releaseStatus: filters.releaseStatus,
          sort: [filters.sort],
          page: pageParam,
          perPage,
        },
        signal,
      );
    },
    getNextPageParam: (lastPage) =>
      lastPage.pageInfo.hasNextPage ? lastPage.pageInfo.currentPage + 1 : undefined,
  });

  const items = useMemo<MediaSummary[]>(() => {
    const pages = query.data?.pages ?? [];
    const seenKeys = new Set<string>();
    const flattened: MediaSummary[] = [];

    for (const page of pages) {
      for (const item of page.items) {
        if (!seenKeys.has(item.key)) {
          seenKeys.add(item.key);
          flattened.push(item);
        }
      }
    }

    return filterFamilyFriendlyItems(flattened, familyFriendly);
  }, [query.data, familyFriendly]);

  const firstPage = query.data?.pages[0];
  const studioName = isStudioResult(firstPage) ? (firstPage.studio?.name ?? null) : null;
  const totalCount = firstPage?.pageInfo.total ?? 0;

  return {
    items,
    totalCount,
    studioName,
    hasNextPage: query.hasNextPage,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isFetchingNextPage: query.isFetchingNextPage,
    isError: query.isError,
    error: query.error,
    fetchNextPage: query.fetchNextPage,
    refetch: query.refetch,
  };
}
