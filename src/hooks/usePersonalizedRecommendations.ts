import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  MAX_RECOMMENDATION_SEEDS,
  aggregatePersonalizedRecommendations,
  selectRecommendationSeeds,
  type PersonalizedRecommendation,
} from '@/features/recommendations/recommendationsEngine';
import { isFamilyFriendlyMedia } from '@/lib/contentFilter';
import { STALE_TIMES, mediaQueryKeys } from '@/lib/queryClient';
import { RateLimitError, createAbortError, isAbortError } from '@/services/api/rateLimiter';
import { getMediaDetail } from '@/services/mediaService';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { LibraryEntry } from '@/types/library';
import type { MediaItem } from '@/types/media';

interface PersonalizedSeedsQueryData {
  seedDetails: MediaItem[];
  failedCount: number;
  hadRateLimitError: boolean;
}

export interface UsePersonalizedRecommendationsResult {
  seeds: LibraryEntry[];
  items: PersonalizedRecommendation[];
  isHydrated: boolean;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  failedCount: number;
  hadRateLimitError: boolean;
  hasLibraryEntries: boolean;
  refetch: () => Promise<unknown>;
}

/**
 * Fetches personalized recommendations from up to 4 top library seeds using AniList
 * details cached for 24h (`STALE_TIMES.RECOMMENDATIONS`), excluding library titles.
 */
export function usePersonalizedRecommendations(): UsePersonalizedRecommendationsResult {
  const entries = useLibraryStore((state) => state.entries);
  const isHydrated = useLibraryStore((state) => state.isHydrated);
  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);
  const familyFriendly = usePreferencesStore((state) => state.familyFriendly);

  const entryList = useMemo(() => Object.values(entries), [entries]);

  const seeds = useMemo(
    () => selectRecommendationSeeds(entryList, MAX_RECOMMENDATION_SEEDS),
    [entryList],
  );

  const sortedSeedIds = useMemo(
    () => seeds.map((seed) => seed.anilistId).sort((a, b) => a - b),
    [seeds],
  );

  const query = useQuery<PersonalizedSeedsQueryData>({
    queryKey: mediaQueryKeys.recommendations(sortedSeedIds),
    enabled: isHydrated && sortedSeedIds.length > 0,
    staleTime: STALE_TIMES.RECOMMENDATIONS,
    queryFn: async ({ signal }) => {
      const seedDetails: MediaItem[] = [];
      let failedCount = 0;
      let hadRateLimitError = false;
      let lastError: unknown = null;

      for (const anilistId of sortedSeedIds) {
        if (signal.aborted) {
          throw createAbortError(signal);
        }

        try {
          const detail = await getMediaDetail(anilistId, signal);
          if (detail) {
            seedDetails.push(detail);
          }
        } catch (error) {
          if (isAbortError(error)) {
            throw error;
          }
          failedCount += 1;
          lastError = error;
          if (error instanceof RateLimitError) {
            hadRateLimitError = true;
          }
        }
      }

      if (seedDetails.length === 0 && failedCount > 0 && lastError !== null) {
        throw lastError;
      }

      return {
        seedDetails,
        failedCount,
        hadRateLimitError,
      };
    },
  });

  const libraryKeys = useMemo(() => new Set(Object.keys(entries)), [entries]);

  const items = useMemo(() => {
    const seedDetails = query.data?.seedDetails ?? [];
    if (seedDetails.length === 0) {
      return [];
    }
    const aggregated = aggregatePersonalizedRecommendations({
      seedDetails,
      libraryKeys,
      titleLanguage,
    });
    return familyFriendly
      ? aggregated.filter((rec) => isFamilyFriendlyMedia(rec.media))
      : aggregated;
  }, [query.data, libraryKeys, titleLanguage, familyFriendly]);

  return {
    seeds,
    items,
    isHydrated,
    isLoading: !isHydrated || (sortedSeedIds.length > 0 && query.isLoading),
    isError: query.isError,
    error: query.error,
    failedCount: query.data?.failedCount ?? 0,
    hadRateLimitError: query.data?.hadRateLimitError ?? false,
    hasLibraryEntries: entryList.length > 0,
    refetch: query.refetch,
  };
}
