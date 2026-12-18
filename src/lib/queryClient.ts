import { QueryClient } from '@tanstack/react-query';
import type {
  PersistedClient,
  Persister,
  PersistQueryClientProviderProps,
} from '@tanstack/react-query-persist-client';
import { DUME_STORES, getDumeDb } from '@/repositories/indexedDb';
import { ApiError, RateLimitError, isAbortError } from '@/services/api/rateLimiter';
import type {
  MediaReleaseStatus,
  MediaSearchParams,
  MediaSeason,
  TrendingMediaParams,
} from '@/types/media';
import type { WeeklyScheduleParams } from '@/types/schedule';

/**
 * Cache TTLs aligned with PLAN.md §2.3 to minimize API bursts and avoid HTTP 429.
 */
export const STALE_TIMES = {
  MEDIA_DETAIL: 1000 * 60 * 60 * 12,
  MEDIA_DETAIL_FINISHED: 1000 * 60 * 60 * 24,
  EPISODES: 1000 * 60 * 60 * 24,
  EPISODES_FINISHED: 1000 * 60 * 60 * 24 * 7,
  THEMES: 1000 * 60 * 60 * 24 * 7,
  RECOMMENDATIONS: 1000 * 60 * 60 * 24,
  NEWS: 1000 * 60 * 60 * 3,
  GENERAL_NEWS: 1000 * 60 * 60,
  SCHEDULE: 1000 * 60 * 30,
  LIBRARY_BATCH_SYNC: 1000 * 60 * 45,
  SEARCH: 1000 * 60 * 10,
  TRANSLATION: 1000 * 60 * 60 * 24 * 30,
  EXTERNAL_SEARCH: 1000 * 60 * 30,
  EXTERNAL_EPISODES: 1000 * 60 * 15,
  EXTERNAL_SOURCES: 1000 * 60 * 5,
  EXTERNAL_MANGA_SEARCH: 1000 * 60 * 15,
  EXTERNAL_MANGA_CHAPTERS: 1000 * 60 * 10,
  EXTERNAL_MANGA_PAGES: 1000 * 60 * 4,
} as const;

export const QUERY_CACHE_MAX_AGE = 1000 * 60 * 60 * 24 * 30;
export const QUERY_GC_TIME = 1000 * 60 * 60 * 24 * 7;
/** Max 32-bit signed timer-safe GC window (~24 days) to avoid Node/browser TimeoutOverflowWarning. */
export const TRANSLATION_GC_TIME = 1000 * 60 * 60 * 24 * 24;

export function getMediaStaleTime(releaseStatus?: MediaReleaseStatus | null): number {
  return releaseStatus === 'FINISHED'
    ? STALE_TIMES.MEDIA_DETAIL_FINISHED
    : STALE_TIMES.MEDIA_DETAIL;
}

export function getEpisodesStaleTime(releaseStatus?: MediaReleaseStatus | null): number {
  return releaseStatus === 'FINISHED' ? STALE_TIMES.EPISODES_FINISHED : STALE_TIMES.EPISODES;
}

export const mediaQueryKeys = {
  all: ['media'] as const,
  discover: (params: Omit<MediaSearchParams, 'page'> = {}) =>
    ['media', 'discover', params] as const,
  search: (params: MediaSearchParams = {}) => ['media', 'search', params] as const,
  trending: (params: TrendingMediaParams = {}) => ['media', 'trending', params] as const,
  detail: (anilistId: number) => ['media', 'detail', anilistId] as const,
  themes: (malId: number) => ['media', 'themes', malId] as const,
  studio: (studioId: number, familyFriendly = false) =>
    ['media', 'studio', studioId, familyFriendly] as const,
  upcomingSeason: (
    season: MediaSeason,
    seasonYear: number,
    category: 'ALL' | 'ANIME' | 'DONGHUA',
    familyFriendly: boolean,
  ) => ['media', 'upcomingSeason', season, seasonYear, category, familyFriendly] as const,
  streamingLinks: (mediaKey: string) => ['media', 'streamingLinks', mediaKey] as const,
  batch: (ids: readonly number[]) => ['media', 'batch', [...ids].sort((a, b) => a - b)] as const,
  trackedAiring: (ids: readonly number[]) =>
    ['media', 'trackedAiring', [...ids].sort((a, b) => a - b)] as const,
  episodes: (idOrKey: number | string, page = 1) => ['media', 'episodes', idOrKey, page] as const,
  episodeDetail: (malId: number, episode: number) =>
    ['media', 'episodeDetail', malId, episode] as const,
  news: (mediaKey: string) => ['media', 'news', mediaKey] as const,
  generalNews: () => ['media', 'generalNews'] as const,
  recommendations: (seedIds: readonly number[]) =>
    ['media', 'recommendations', [...seedIds].sort((a, b) => a - b)] as const,
  translation: (textHash: string) => ['media', 'translation', 'es', textHash] as const,
  schedule: (params: WeeklyScheduleParams) => ['media', 'schedule', params] as const,
};

export const externalSourceQueryKeys = {
  root: ['externalSources'] as const,
  search: (baseUrl: string, provider: string, query: string) =>
    ['externalSources', 'search', baseUrl, provider, query] as const,
  episodes: (baseUrl: string, provider: string, slug: string) =>
    ['externalSources', 'episodes', baseUrl, provider, slug] as const,
  sources: (baseUrl: string, provider: string, slug: string, episode: number) =>
    ['externalSources', 'sources', baseUrl, provider, slug, episode] as const,
  mangaSearch: (baseUrl: string, provider: string, query: string) =>
    ['externalSources', 'manga', 'search', baseUrl, provider, query] as const,
  mangaChapters: (baseUrl: string, provider: string, slug: string, lang: string) =>
    ['externalSources', 'manga', 'chapters', baseUrl, provider, slug, lang] as const,
  mangaPages: (baseUrl: string, provider: string, chapterId: string) =>
    ['externalSources', 'manga', 'pages', baseUrl, provider, chapterId] as const,
};

/**
 * IndexedDB-backed persister for TanStack Query cache.
 * Fails silently when IndexedDB is unavailable or blocked so the app never breaks.
 */
export function createIdbPersister(storageKey = 'tanstack-query-cache'): Persister {
  return {
    persistClient: async (client: PersistedClient): Promise<void> => {
      try {
        const db = await getDumeDb();
        if (!db) {
          return;
        }
        await db.put(DUME_STORES.QUERY_CACHE, client, storageKey);
      } catch {
        // Ignore persistence errors (e.g., quota exceeded or private mode restrictions).
      }
    },
    restoreClient: async (): Promise<PersistedClient | undefined> => {
      try {
        const db = await getDumeDb();
        if (!db) {
          return undefined;
        }
        const cached = await db.get(DUME_STORES.QUERY_CACHE, storageKey);
        return (cached as PersistedClient | undefined) ?? undefined;
      } catch {
        return undefined;
      }
    },
    removeClient: async (): Promise<void> => {
      try {
        const db = await getDumeDb();
        if (!db) {
          return;
        }
        await db.delete(DUME_STORES.QUERY_CACHE, storageKey);
      } catch {
        // Ignore cleanup errors when IndexedDB is unavailable.
      }
    },
  };
}

/**
 * Shared TanStack Query client.
 * `refetchOnWindowFocus` is disabled by default to avoid redundant API bursts.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: STALE_TIMES.SEARCH,
      gcTime: QUERY_GC_TIME,
      retry: (failureCount, error) => {
        if (isAbortError(error) || error instanceof RateLimitError) {
          return false;
        }
        if (
          error instanceof ApiError &&
          error.status !== null &&
          error.status >= 400 &&
          error.status < 500
        ) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

export const queryPersistOptions: PersistQueryClientProviderProps['persistOptions'] = {
  persister: createIdbPersister(),
  maxAge: QUERY_CACHE_MAX_AGE,
  buster: 'dume-v3',
  dehydrateOptions: {
    shouldDehydrateQuery: (query) =>
      query.state.status === 'success' &&
      query.queryKey[0] !== externalSourceQueryKeys.root[0] &&
      query.queryKey[1] !== 'trackedAiring',
  },
};
