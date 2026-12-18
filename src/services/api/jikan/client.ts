import {
  ApiError,
  RateLimitError,
  createAbortError,
  createTimeoutSignal,
  jikanRateLimiter,
  parseRetryAfterMs,
} from '@/services/api/rateLimiter';
import type { EpisodeDetail } from '@/types/episode';
import type { MediaThemes, StreamingLink } from '@/types/media';
import type { MediaNewsContext, NewsItem } from '@/types/news';
import {
  type JikanEpisodesPage,
  mapJikanEpisodeDetail,
  mapJikanEpisodesResponse,
  mapJikanNewsResponse,
  mapJikanStreamingResponse,
  mapJikanThemesResponse,
} from './mapper';

export const JIKAN_BASE_URL = 'https://api.jikan.moe/v4';
export const JIKAN_REQUEST_TIMEOUT_MS = 9_000;
export const JIKAN_EPISODES_TIMEOUT_MS = 4_500;

/** Type guard verifying that a MyAnimeList identifier is a positive integer. */
export function isValidMalId(malId: number | null | undefined): malId is number {
  return typeof malId === 'number' && Number.isInteger(malId) && malId > 0;
}

async function jikanFetchJson(
  path: string,
  signal?: AbortSignal,
  timeoutMs: number = JIKAN_REQUEST_TIMEOUT_MS,
): Promise<unknown | null> {
  return jikanRateLimiter.schedule(async () => {
    const timeout = createTimeoutSignal(timeoutMs, signal);

    try {
      const response = await fetch(`${JIKAN_BASE_URL}${path}`, {
        headers: { Accept: 'application/json' },
        signal: timeout.signal,
      });

      if (response.status === 404) {
        return null;
      }

      if (response.status === 429) {
        throw new RateLimitError(
          'JIKAN',
          'Límite de peticiones alcanzado en Jikan v4.',
          parseRetryAfterMs(response.headers.get('Retry-After')),
        );
      }

      if (!response.ok) {
        throw new ApiError(`Error de Jikan (${response.status})`, {
          provider: 'JIKAN',
          status: response.status,
          retryable: response.status >= 500,
        });
      }

      return (await response.json()) as unknown;
    } catch (error) {
      if (signal?.aborted) {
        throw createAbortError(signal);
      }
      if (timeout.didTimeout()) {
        throw new ApiError('Jikan v4 tardó demasiado en responder (tiempo de espera agotado).', {
          provider: 'JIKAN',
          status: 504,
          retryable: true,
          cause: error,
        });
      }
      throw error;
    } finally {
      timeout.cleanup();
    }
  }, signal);
}

/** Fetches a paginated list of episodes from Jikan v4 for a valid MAL anime ID. */
export async function fetchJikanEpisodes(
  malId: number | null,
  page = 1,
  signal?: AbortSignal,
  timeoutMs: number = JIKAN_EPISODES_TIMEOUT_MS,
): Promise<JikanEpisodesPage> {
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;

  if (!isValidMalId(malId)) {
    return {
      items: [],
      currentPage: safePage,
      lastPage: 1,
      hasNextPage: false,
    };
  }

  const raw = await jikanFetchJson(`/anime/${malId}/episodes?page=${safePage}`, signal, timeoutMs);
  if (raw === null) {
    return {
      items: [],
      currentPage: safePage,
      lastPage: 1,
      hasNextPage: false,
    };
  }

  return mapJikanEpisodesResponse(raw, safePage);
}

/** Fetches detailed metadata and synopsis for a specific episode from Jikan v4. */
export async function fetchJikanEpisodeDetail(
  malId: number | null,
  episodeNumber: number,
  signal?: AbortSignal,
): Promise<EpisodeDetail | null> {
  if (!isValidMalId(malId) || !Number.isInteger(episodeNumber) || episodeNumber <= 0) {
    return null;
  }

  const raw = await jikanFetchJson(`/anime/${malId}/episodes/${episodeNumber}`, signal);
  if (raw === null) {
    return null;
  }

  return mapJikanEpisodeDetail(raw);
}

/** Fetches recent news items from Jikan v4, routing MANGA to /manga and ANIME/DONGHUA to /anime. */
export async function fetchJikanNews(
  context: MediaNewsContext,
  signal?: AbortSignal,
): Promise<NewsItem[]> {
  if (!isValidMalId(context.malId)) {
    return [];
  }

  const resource = context.category === 'MANGA' ? 'manga' : 'anime';
  const raw = await jikanFetchJson(`/${resource}/${context.malId}/news`, signal);
  if (raw === null) {
    return [];
  }

  return mapJikanNewsResponse(raw, context);
}

/** Fetches official streaming links from Jikan v4 for a valid MAL anime ID. */
export async function fetchJikanStreamingLinks(
  malId: number | null,
  signal?: AbortSignal,
): Promise<StreamingLink[]> {
  if (!isValidMalId(malId)) {
    return [];
  }

  const raw = await jikanFetchJson(`/anime/${malId}/streaming`, signal);
  if (raw === null) {
    return [];
  }

  return mapJikanStreamingResponse(raw);
}

/** Fetches opening and ending themes from Jikan v4 for a valid MAL anime ID. */
export async function fetchAnimeThemes(
  malId: number | null,
  signal?: AbortSignal,
): Promise<MediaThemes> {
  if (!isValidMalId(malId)) {
    return { openings: [], endings: [] };
  }

  const raw = await jikanFetchJson(`/anime/${malId}/themes`, signal);
  if (raw === null) {
    return { openings: [], endings: [] };
  }

  return mapJikanThemesResponse(raw);
}
