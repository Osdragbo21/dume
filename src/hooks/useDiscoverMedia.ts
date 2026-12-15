import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { STALE_TIMES, mediaQueryKeys } from '@/lib/queryClient';
import { getTrendingMedia, searchMedia } from '@/services/mediaService';
import type { MediaCategory, MediaReleaseStatus, MediaSort, MediaSummary } from '@/types/media';

export const DEFAULT_DISCOVER_PER_PAGE = 20;

export interface DiscoverMediaFilters {
  search?: string;
  category: MediaCategory | 'ALL';
  genre?: string;
  releaseStatus?: MediaReleaseStatus;
  sort: MediaSort;
  perPage?: number;
}

export function useDiscoverMedia(filters: DiscoverMediaFilters) {
  const normalizedSearch = filters.search?.trim() || undefined;
  const normalizedGenre = filters.genre?.trim() || undefined;
  const perPage = filters.perPage ?? DEFAULT_DISCOVER_PER_PAGE;

  const query = useInfiniteQuery({
    queryKey: mediaQueryKeys.discover({
      search: normalizedSearch,
      category: filters.category,
      genre: normalizedGenre,
      releaseStatus: filters.releaseStatus,
      sort: [filters.sort],
      perPage,
    }),
    initialPageParam: 1,
    staleTime: STALE_TIMES.SEARCH,
    queryFn: ({ pageParam, signal }) => {
      const isPureTrending =
        !normalizedSearch &&
        !normalizedGenre &&
        !filters.releaseStatus &&
        filters.sort === 'TRENDING_DESC';

      if (isPureTrending) {
        return getTrendingMedia(
          {
            category: filters.category,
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

    return flattened;
  }, [query.data]);

  const totalCount = query.data?.pages[0]?.pageInfo.total ?? 0;

  return {
    items,
    totalCount,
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
