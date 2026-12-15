import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { STALE_TIMES, mediaQueryKeys } from '@/lib/queryClient';
import { getMediaBatchByIds } from '@/services/mediaService';
import { useLibraryStore } from '@/stores/useLibraryStore';

/**
 * Refreshes releasing/upcoming library metadata in a single GraphQL `id_in` batch
 * after IndexedDB hydration without overwriting user progress or notes.
 */
export function useLibraryBatchSync(): void {
  const isHydrated = useLibraryStore((state) => state.isHydrated);
  const entries = useLibraryStore((state) => state.entries);
  const syncMediaSnapshots = useLibraryStore((state) => state.syncMediaSnapshots);
  const lastAppliedTimestampRef = useRef(0);

  const airingIds = useMemo(() => {
    const ids = new Set<number>();
    for (const entry of Object.values(entries)) {
      const status = entry.snapshot.releaseStatus;
      if (
        (status === 'RELEASING' || status === 'NOT_YET_RELEASED') &&
        Number.isInteger(entry.anilistId) &&
        entry.anilistId > 0
      ) {
        ids.add(entry.anilistId);
      }
    }
    return Array.from(ids).sort((a, b) => a - b);
  }, [entries]);

  const batchQuery = useQuery({
    queryKey: mediaQueryKeys.batch(airingIds),
    enabled: isHydrated && airingIds.length > 0,
    staleTime: STALE_TIMES.LIBRARY_BATCH_SYNC,
    retry: false,
    queryFn: ({ signal }) => getMediaBatchByIds(airingIds, signal),
  });

  useEffect(() => {
    if (
      !batchQuery.data ||
      batchQuery.data.length === 0 ||
      batchQuery.dataUpdatedAt === lastAppliedTimestampRef.current
    ) {
      return;
    }

    lastAppliedTimestampRef.current = batchQuery.dataUpdatedAt;
    void syncMediaSnapshots(batchQuery.data);
  }, [batchQuery.data, batchQuery.dataUpdatedAt, syncMediaSnapshots]);
}
