import { useQuery } from '@tanstack/react-query';
import {
  STALE_TIMES,
  getEpisodesStaleTime,
  getMediaStaleTime,
  mediaQueryKeys,
} from '@/lib/queryClient';
import {
  getEpisodeDetail,
  getMediaDetail,
  getMediaEpisodes,
  getMediaNews,
  getMergedStreamingLinks,
} from '@/services/mediaService';
import type { EpisodeDetail, EpisodeListResult, EpisodeSummary } from '@/types/episode';
import type { MediaItem, MediaReleaseStatus, StreamingLink } from '@/types/media';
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
  const canLoadEpisodes = Boolean(enabled && media && media.category !== 'MANGA');

  return useQuery<EpisodeListResult>({
    queryKey: mediaQueryKeys.episodes(media?.malId ?? media?.key ?? 'none', page),
    enabled: canLoadEpisodes,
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
