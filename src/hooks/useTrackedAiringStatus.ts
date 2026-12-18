import { QueryClientContext, useQuery } from '@tanstack/react-query';
import { useContext, useMemo } from 'react';
import { STALE_TIMES, mediaQueryKeys, queryClient } from '@/lib/queryClient';
import { fetchAiringStatusBatch } from '@/services/mediaService';
import { useLibraryStore } from '@/stores/useLibraryStore';
import type { LibraryEntry } from '@/types/library';
import type { TrackedAiringStatus } from '@/types/schedule';

export function selectTrackedAnimeEntries(
  entriesMap: Record<string, LibraryEntry>,
): LibraryEntry[] {
  return Object.values(entriesMap)
    .filter(
      (entry) =>
        entry.deletedAt === null &&
        entry.category !== 'MANGA' &&
        (entry.status === 'ACTIVE' || entry.status === 'PLANNED'),
    )
    .sort((a, b) => a.anilistId - b.anilistId);
}

export function extractValidTrackedAnilistIds(entries: readonly LibraryEntry[]): number[] {
  return Array.from(
    new Set(entries.map((entry) => entry.anilistId).filter((id) => Number.isInteger(id) && id > 0)),
  ).sort((a, b) => a - b);
}

export function useTrackedAiringStatus() {
  const contextClient = useContext(QueryClientContext);
  const entriesMap = useLibraryStore((state) => state.entries);

  const trackedEntries = useMemo(() => selectTrackedAnimeEntries(entriesMap), [entriesMap]);
  const trackedIds = useMemo(() => extractValidTrackedAnilistIds(trackedEntries), [trackedEntries]);

  const hasProvider = Boolean(contextClient);
  const query = useQuery<Record<number, TrackedAiringStatus>>(
    {
      queryKey: mediaQueryKeys.trackedAiring(trackedIds),
      enabled: hasProvider && trackedIds.length > 0,
      staleTime: STALE_TIMES.SCHEDULE,
      queryFn: ({ signal }) => fetchAiringStatusBatch(trackedIds, signal),
    },
    contextClient ?? queryClient,
  );

  return {
    statusById: query.data ?? {},
    trackedEntries,
    trackedIds,
    isLoading: hasProvider && trackedIds.length > 0 ? query.isLoading : false,
    isFetching: hasProvider && trackedIds.length > 0 ? query.isFetching : false,
    isError: hasProvider && trackedIds.length > 0 ? query.isError : false,
    error: query.error,
    refetch: query.refetch,
  };
}
