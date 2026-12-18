import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  STALE_TIMES,
  getEpisodesStaleTime,
  getMediaStaleTime,
  mediaQueryKeys,
} from '@/lib/queryClient';
import {
  buildInstantAniListEpisodeList,
  getAnimeThemes,
  getEpisodeDetail,
  getMediaDetail,
  getMediaEpisodes,
  getMediaNews,
  getMergedStreamingLinks,
  isSingleEntryAnime,
  mergeJikanEpisodesWithAniListBase,
} from '@/services/mediaService';
import type { EpisodeDetail, EpisodeListResult, EpisodeSummary } from '@/types/episode';
import type { MediaItem, MediaReleaseStatus, MediaThemes, StreamingLink } from '@/types/media';
import type { NewsItem } from '@/types/news';

export function useMediaDetail(anilistId: number | null) {
  const isValidId = anilistId !== null && Number.isInteger(anilistId) && anilistId > 0;

  return useQuery<MediaItem | null>({
    queryKey: mediaQueryKeys.detail(isValidId ? anilistId : 0),
    enabled: isValidId,
    staleTime: (query) => getMediaStaleTime(query.state.data?.releaseStatus),
    queryFn: ({ signal }) => {
      if (!isValidId) {
        return Promise.resolve(null);
      }
      return getMediaDetail(anilistId, signal);
    },
  });
}

export function useMergedStreamingLinks(media: MediaItem | null | undefined) {
  const canEnrich = Boolean(media && media.category !== 'MANGA' && media.malId !== null);

  const query = useQuery<StreamingLink[]>({
    queryKey: mediaQueryKeys.streamingLinks(media?.key ?? 'none'),
    enabled: canEnrich,
    staleTime: getMediaStaleTime(media?.releaseStatus),
    queryFn: ({ signal }) => {
      if (!media) {
        return Promise.resolve([]);
      }
      return getMergedStreamingLinks(
        {
          anilistLinks: media.streamingLinks,
          malId: media.malId,
          category: media.category,
        },
        signal,
      );
    },
  });

  return {
    links: query.data ?? media?.streamingLinks ?? [],
    isEnriching: query.isFetching,
  };
}

export interface UseMediaEpisodesOptions {
  media: MediaItem | null | undefined;
  page: number;
  enabled: boolean;
}

export function useMediaEpisodes({ media, page, enabled }: UseMediaEpisodesOptions) {
  const isSingleEntry = Boolean(media && isSingleEntryAnime(media));
  const instantBase = useMemo(
    () =>
      media && media.category !== 'MANGA' ? buildInstantAniListEpisodeList(media, page) : null,
    [media, page],
  );

  const shouldQueryJikan = Boolean(
    enabled && media && media.category !== 'MANGA' && !isSingleEntry && media.malId !== null,
  );

  const query = useQuery<EpisodeListResult>({
    queryKey: mediaQueryKeys.episodes(media?.malId ?? media?.key ?? 'none', page),
    enabled: shouldQueryJikan,
    retry: false,
    staleTime: getEpisodesStaleTime(media?.releaseStatus),
    queryFn: ({ signal }) => {
      if (!media) {
        return Promise.resolve({
          items: [],
          currentPage: page,
          lastPage: 1,
          hasNextPage: false,
          source: 'ANILIST_FALLBACK',
        });
      }
      return getMediaEpisodes(
        {
          malId: media.malId,
          page,
          fallbackStreamingEpisodes: media.streamingEpisodes,
          totalEpisodes: media.totalEpisodes,
        },
        signal,
      );
    },
  });

  const resolvedData = useMemo<EpisodeListResult | undefined>(() => {
    if (!media || media.category === 'MANGA') {
      return undefined;
    }

    if (!shouldQueryJikan) {
      return instantBase ?? undefined;
    }

    if (query.data) {
      const mediaDurationSeconds =
        typeof media.durationMinutes === 'number' && media.durationMinutes > 0
          ? media.durationMinutes * 60
          : null;
      const fallbackThumbnail =
        media.bannerImage ?? media.coverImage.extraLarge ?? media.coverImage.large ?? null;

      return instantBase
        ? mergeJikanEpisodesWithAniListBase(query.data, instantBase, {
            mediaDurationSeconds,
            fallbackThumbnail,
          })
        : query.data;
    }

    if (instantBase && instantBase.items.length > 0) {
      return instantBase;
    }

    return undefined;
  }, [media, shouldQueryJikan, query.data, instantBase]);

  return {
    data: resolvedData,
    isLoading: shouldQueryJikan ? !resolvedData && query.isLoading : false,
    isFetching: shouldQueryJikan && query.isFetching,
    isEnriching: shouldQueryJikan && query.isFetching,
    isError: shouldQueryJikan && !resolvedData && query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export interface UseEpisodeDetailOptions {
  malId: number | null;
  episode: EpisodeSummary | null;
  releaseStatus?: MediaReleaseStatus | null;
  enabled: boolean;
}

export function useEpisodeDetail({
  malId,
  episode,
  releaseStatus,
  enabled,
}: UseEpisodeDetailOptions) {
  const canLoadDetail = Boolean(
    enabled && malId !== null && episode !== null && episode.hasDetailedSynopsis,
  );

  return useQuery<EpisodeDetail | null>({
    queryKey: mediaQueryKeys.episodeDetail(malId ?? 0, episode?.number ?? 0),
    enabled: canLoadDetail,
    staleTime: getEpisodesStaleTime(releaseStatus),
    queryFn: ({ signal }) => {
      if (malId === null || !episode) {
        return Promise.resolve(null);
      }
      return getEpisodeDetail(
        {
          malId,
          episodeNumber: episode.number,
          fallbackSummary: episode,
        },
        signal,
      );
    },
  });
}

export interface UseMediaNewsOptions {
  media: MediaItem | null | undefined;
  title: string;
  enabled: boolean;
}

export function useMediaNews({ media, title, enabled }: UseMediaNewsOptions) {
  const canLoadNews = Boolean(enabled && media && media.malId !== null);

  return useQuery<NewsItem[]>({
    queryKey: mediaQueryKeys.news(media?.key ?? 'none'),
    enabled: canLoadNews,
    staleTime: STALE_TIMES.NEWS,
    queryFn: ({ signal }) => {
      if (!media || media.malId === null) {
        return Promise.resolve([]);
      }
      return getMediaNews(
        {
          mediaKey: media.key,
          mediaTitle: title,
          malId: media.malId,
          category: media.category,
        },
        signal,
      );
    },
  });
}

export function useAnimeThemes(malId: number | null, enabled: boolean) {
  const isValidMal = malId !== null && Number.isInteger(malId) && malId > 0;
  const canLoad = Boolean(enabled && isValidMal);

  return useQuery<MediaThemes>({
    queryKey: mediaQueryKeys.themes(isValidMal ? malId : 0),
    enabled: canLoad,
    retry: false,
    staleTime: STALE_TIMES.THEMES,
    queryFn: ({ signal }) => {
      if (!canLoad || !isValidMal) {
        return Promise.resolve({ openings: [], endings: [] });
      }
      return getAnimeThemes(malId, signal);
    },
  });
}
