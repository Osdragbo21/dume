import {
  fetchAniListBatchByIds,
  fetchAniListDetail,
  fetchAniListSearch,
  fetchAniListTrending,
  fetchAniListWeeklySchedule,
} from '@/services/api/anilist/client';
import { mapAniListStreamingEpisodesToFallback } from '@/services/api/anilist/mapper';
import {
  fetchExternalEpisodeSources,
  fetchExternalEpisodes,
  fetchExternalHealth,
  fetchExternalSearch,
} from '@/services/api/externalSources/client';
import {
  fetchJikanEpisodeDetail,
  fetchJikanEpisodes,
  fetchJikanNews,
  fetchJikanStreamingLinks,
  isValidMalId,
} from '@/services/api/jikan/client';
import { fetchGeneralNewsFeed } from '@/services/api/news/client';
import { isAbortError } from '@/services/api/rateLimiter';
import { translateTextEnToEs } from '@/services/api/translate/client';
import type {
  ExternalEpisodesResponse,
  ExternalHealthResponse,
  ExternalSearchResponse,
  ExternalSourcesResponse,
} from '@/types/externalSource';
import type {
  EpisodeDetail,
  EpisodeFallbackReason,
  EpisodeListResult,
  EpisodeSummary,
} from '@/types/episode';
import type {
  MediaCategory,
  MediaItem,
  MediaSearchParams,
  MediaStreamingEpisode,
  MediaSummary,
  PaginatedResult,
  StreamingLink,
  TrendingMediaParams,
} from '@/types/media';
import type { GeneralNewsFeedResult, MediaNewsContext, NewsItem } from '@/types/news';
import type { AiringScheduleItem, WeeklyScheduleParams } from '@/types/schedule';

export const ANILIST_BATCH_SIZE = 50;

export interface GetMediaEpisodesParams {
  malId: number | null;
  page?: number;
  fallbackStreamingEpisodes?: MediaStreamingEpisode[];
  totalEpisodes?: number | null;
}

export interface GetEpisodeDetailParams {
  malId: number | null;
  episodeNumber: number;
  fallbackSummary?: EpisodeSummary;
}

export interface GetMergedStreamingLinksParams {
  anilistLinks: StreamingLink[];
  malId: number | null;
  category: MediaCategory;
}

function normalizeUrlKey(url: string): string {
  return url.trim().toLowerCase().replace(/\/+$/, '');
}

function normalizeSiteKey(site: string): string {
  return site.trim().toLowerCase();
}

function deduplicateStreamingLinks(links: StreamingLink[]): StreamingLink[] {
  const seenUrls = new Set<string>();
  const seenSites = new Set<string>();
  const result: StreamingLink[] = [];

  for (const link of links) {
    const urlKey = normalizeUrlKey(link.url);
    const siteKey = normalizeSiteKey(link.site);
    if (!urlKey || !siteKey || seenUrls.has(urlKey) || seenSites.has(siteKey)) {
      continue;
    }
    seenUrls.add(urlKey);
    seenSites.add(siteKey);
    result.push(link);
  }

  return result;
}

function buildFallbackEpisodeList(
  page: number,
  fallbackStreamingEpisodes?: MediaStreamingEpisode[],
  totalEpisodes?: number | null,
  fallbackReason?: EpisodeFallbackReason,
): EpisodeListResult {
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;
  const reasonPatch = fallbackReason ? { fallbackReason } : {};

  if (safePage > 1) {
    return {
      items: [],
      currentPage: safePage,
      lastPage: 1,
      hasNextPage: false,
      source: 'ANILIST_FALLBACK',
      ...reasonPatch,
    };
  }

  const mappedStreaming = mapAniListStreamingEpisodesToFallback(fallbackStreamingEpisodes);
  if (mappedStreaming.length > 0) {
    return {
      items: mappedStreaming,
      currentPage: 1,
      lastPage: 1,
      hasNextPage: false,
      source: 'ANILIST_FALLBACK',
      ...reasonPatch,
    };
  }

  if (typeof totalEpisodes === 'number' && Number.isInteger(totalEpisodes) && totalEpisodes > 0) {
    const placeholders: EpisodeSummary[] = Array.from({ length: totalEpisodes }, (_, index) => {
      const episodeNumber = index + 1;
      return {
        number: episodeNumber,
        title: `Episodio ${episodeNumber}`,
        airedAt: null,
        isFiller: false,
        isRecap: false,
        thumbnail: null,
        streamUrl: null,
        hasDetailedSynopsis: false,
      };
    });

    return {
      items: placeholders,
      currentPage: 1,
      lastPage: 1,
      hasNextPage: false,
      source: 'ANILIST_FALLBACK',
      ...reasonPatch,
    };
  }

  return {
    items: [],
    currentPage: 1,
    lastPage: 1,
    hasNextPage: false,
    source: 'ANILIST_FALLBACK',
    ...reasonPatch,
  };
}

export function searchMedia(
  params: MediaSearchParams,
  signal?: AbortSignal,
): Promise<PaginatedResult<MediaSummary>> {
  return fetchAniListSearch(params, signal);
}

export function getTrendingMedia(
  params?: TrendingMediaParams,
  signal?: AbortSignal,
): Promise<PaginatedResult<MediaSummary>> {
  return fetchAniListTrending(params, signal);
}

export function getMediaDetail(anilistId: number, signal?: AbortSignal): Promise<MediaItem | null> {
  return fetchAniListDetail(anilistId, signal);
}

export function getWeeklySchedule(
  params: WeeklyScheduleParams,
  signal?: AbortSignal,
): Promise<PaginatedResult<AiringScheduleItem>> {
  return fetchAniListWeeklySchedule(params, signal);
}

/**
 * Fetches multiple media summaries in GraphQL batches of up to 50 unique AniList IDs.
 */
export async function getMediaBatchByIds(
  anilistIds: number[],
  signal?: AbortSignal,
): Promise<MediaSummary[]> {
  const uniqueIds = Array.from(new Set(anilistIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (uniqueIds.length === 0) {
    return [];
  }

  const results: MediaSummary[] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += ANILIST_BATCH_SIZE) {
    const chunk = uniqueIds.slice(offset, offset + ANILIST_BATCH_SIZE);
    const batch = await fetchAniListBatchByIds(chunk, signal);
    results.push(...batch);
  }

  return results;
}

/**
 * Loads episodes on demand from Jikan when a valid `malId` exists,
 * degrading cleanly to AniList `streamingEpisodes` or numbered placeholders otherwise.
 */
export async function getMediaEpisodes(
  { malId, page = 1, fallbackStreamingEpisodes, totalEpisodes }: GetMediaEpisodesParams,
  signal?: AbortSignal,
): Promise<EpisodeListResult> {
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;

  if (!isValidMalId(malId)) {
    return buildFallbackEpisodeList(
      safePage,
      fallbackStreamingEpisodes,
      totalEpisodes,
      'NO_MAL_ID',
    );
  }

  const fallbackByNumber = new Map<number, EpisodeSummary>();
  for (const fallbackEpisode of mapAniListStreamingEpisodesToFallback(fallbackStreamingEpisodes)) {
    if (!fallbackByNumber.has(fallbackEpisode.number)) {
      fallbackByNumber.set(fallbackEpisode.number, fallbackEpisode);
    }
  }

  try {
    const jikanPage = await fetchJikanEpisodes(malId, safePage, signal);
    if (jikanPage.items.length > 0) {
      const mergedItems = jikanPage.items.map((episode) => {
        const fallback = fallbackByNumber.get(episode.number);
        return {
          ...episode,
          thumbnail: episode.thumbnail ?? fallback?.thumbnail ?? null,
          streamUrl: fallback?.streamUrl ?? episode.streamUrl ?? null,
        };
      });

      return {
        ...jikanPage,
        items: mergedItems,
        source: 'JIKAN',
      };
    }

    if (safePage === 1) {
      const fallback = buildFallbackEpisodeList(
        1,
        fallbackStreamingEpisodes,
        totalEpisodes,
        'JIKAN_UNAVAILABLE',
      );
      if (fallback.items.length > 0) {
        return fallback;
      }
    }

    return {
      ...jikanPage,
      source: 'JIKAN',
    };
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return buildFallbackEpisodeList(
      safePage,
      fallbackStreamingEpisodes,
      totalEpisodes,
      'JIKAN_UNAVAILABLE',
    );
  }
}

/**
 * Loads individual episode synopsis and duration from Jikan on demand.
 */
export async function getEpisodeDetail(
  { malId, episodeNumber, fallbackSummary }: GetEpisodeDetailParams,
  signal?: AbortSignal,
): Promise<EpisodeDetail | null> {
  if (!isValidMalId(malId)) {
    return null;
  }

  const detail = await fetchJikanEpisodeDetail(malId, episodeNumber, signal);
  if (!detail) {
    return null;
  }

  return {
    ...detail,
    thumbnail: detail.thumbnail ?? fallbackSummary?.thumbnail ?? null,
    streamUrl: fallbackSummary?.streamUrl ?? detail.streamUrl ?? null,
  };
}

/**
 * Loads title news on demand from Jikan, returning an empty list when `malId` is missing.
 */
export async function getMediaNews(
  context: MediaNewsContext,
  signal?: AbortSignal,
): Promise<NewsItem[]> {
  if (!isValidMalId(context.malId)) {
    return [];
  }

  return fetchJikanNews(context, signal);
}

/**
 * Loads general anime, donghua, and manga news from CORS-safe Spanish and international outlets.
 */
export function getGeneralNewsFeed(signal?: AbortSignal): Promise<GeneralNewsFeedResult> {
  return fetchGeneralNewsFeed(signal);
}

/**
 * Translates English synopses to Spanish on demand via MyMemory.
 */
export function translateTextToSpanish(text: string, signal?: AbortSignal): Promise<string> {
  return translateTextEnToEs(text, signal);
}

/**
 * Combines primary AniList streaming links with Jikan fallback links for Anime/Donghua,
 * deduplicating by platform name and URL while tolerating Jikan failures.
 */
export async function getMergedStreamingLinks(
  { anilistLinks, malId, category }: GetMergedStreamingLinksParams,
  signal?: AbortSignal,
): Promise<StreamingLink[]> {
  const baseLinks = deduplicateStreamingLinks(anilistLinks);

  if (category === 'MANGA' || !isValidMalId(malId)) {
    return baseLinks;
  }

  try {
    const jikanLinks = await fetchJikanStreamingLinks(malId, signal);
    return deduplicateStreamingLinks([...baseLinks, ...jikanLinks]);
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return baseLinks;
  }
}

export function checkExternalSourceHealth(
  baseUrl: string,
  signal?: AbortSignal,
  timeoutMs?: number,
): Promise<ExternalHealthResponse> {
  return fetchExternalHealth(baseUrl, signal, timeoutMs);
}

export function searchExternalSource(
  baseUrl: string,
  query: string,
  provider: string,
  signal?: AbortSignal,
  timeoutMs?: number,
): Promise<ExternalSearchResponse> {
  return fetchExternalSearch(baseUrl, query, provider, signal, timeoutMs);
}

export function getExternalEpisodes(
  baseUrl: string,
  slug: string,
  provider: string,
  signal?: AbortSignal,
  timeoutMs?: number,
): Promise<ExternalEpisodesResponse> {
  return fetchExternalEpisodes(baseUrl, slug, provider, signal, timeoutMs);
}

export function getExternalEpisodeSources(
  baseUrl: string,
  slug: string,
  episode: number,
  provider: string,
  signal?: AbortSignal,
  timeoutMs?: number,
): Promise<ExternalSourcesResponse> {
  return fetchExternalEpisodeSources(baseUrl, slug, episode, provider, signal, timeoutMs);
}
