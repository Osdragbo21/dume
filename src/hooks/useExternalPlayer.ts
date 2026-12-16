import { useQuery } from '@tanstack/react-query';
import { STALE_TIMES, externalSourceQueryKeys } from '@/lib/queryClient';
import {
  getExternalEpisodeSources,
  getExternalEpisodes,
  searchExternalSource,
} from '@/services/mediaService';

export interface UseExternalMatchSearchParams {
  baseUrl: string;
  provider: string;
  query: string;
  enabled: boolean;
}

export function useExternalMatchSearch({
  baseUrl,
  provider,
  query,
  enabled,
}: UseExternalMatchSearchParams) {
  const trimmedQuery = query.trim();

  return useQuery({
    queryKey: externalSourceQueryKeys.search(baseUrl, provider, trimmedQuery),
    queryFn: ({ signal }) => searchExternalSource(baseUrl, trimmedQuery, provider, signal),
    enabled: Boolean(enabled && baseUrl && provider && trimmedQuery),
    staleTime: STALE_TIMES.EXTERNAL_SEARCH,
    retry: false,
  });
}

export interface UseExternalEpisodesParams {
  baseUrl: string;
  provider: string;
  slug: string | null;
  enabled: boolean;
}

export function useExternalEpisodes({
  baseUrl,
  provider,
  slug,
  enabled,
}: UseExternalEpisodesParams) {
  return useQuery({
    queryKey: externalSourceQueryKeys.episodes(baseUrl, provider, slug ?? ''),
    queryFn: ({ signal }) => getExternalEpisodes(baseUrl, slug!, provider, signal),
    enabled: Boolean(enabled && baseUrl && provider && slug),
    staleTime: STALE_TIMES.EXTERNAL_EPISODES,
    retry: false,
  });
}

export interface UseExternalEpisodeSourcesParams {
  baseUrl: string;
  provider: string;
  slug: string | null;
  episodeNumber: number | null;
  enabled: boolean;
}

export function useExternalEpisodeSources({
  baseUrl,
  provider,
  slug,
  episodeNumber,
  enabled,
}: UseExternalEpisodeSourcesParams) {
  return useQuery({
    queryKey: externalSourceQueryKeys.sources(baseUrl, provider, slug ?? '', episodeNumber ?? 0),
    queryFn: ({ signal }) =>
      getExternalEpisodeSources(baseUrl, slug!, episodeNumber!, provider, signal),
    enabled: Boolean(
      enabled && baseUrl && provider && slug && episodeNumber !== null && episodeNumber > 0,
    ),
    staleTime: STALE_TIMES.EXTERNAL_SOURCES,
    retry: false,
  });
}
