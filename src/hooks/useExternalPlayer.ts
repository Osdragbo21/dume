import { useQuery } from '@tanstack/react-query';
import { resolveExternalSourceTimeoutMs } from '@/config/externalSourcePresets';
import { STALE_TIMES, externalSourceQueryKeys } from '@/lib/queryClient';
import {
  getExternalEpisodeSources,
  getExternalEpisodes,
  searchExternalSource,
} from '@/services/mediaService';
import type { ExternalSourceMode } from '@/types/externalSource';

export interface UseExternalMatchSearchParams {
  baseUrl: string;
  mode?: ExternalSourceMode;
  provider: string;
  query: string;
  enabled: boolean;
}

export function useExternalMatchSearch({
  baseUrl,
  mode = 'local',
  provider,
  query,
  enabled,
}: UseExternalMatchSearchParams) {
  const trimmedQuery = query.trim();
  const timeoutMs = resolveExternalSourceTimeoutMs(mode);

  return useQuery({
    queryKey: externalSourceQueryKeys.search(baseUrl, provider, trimmedQuery),
    queryFn: ({ signal }) =>
      searchExternalSource(baseUrl, trimmedQuery, provider, signal, timeoutMs),
    enabled: Boolean(enabled && baseUrl && provider && trimmedQuery),
    staleTime: STALE_TIMES.EXTERNAL_SEARCH,
    retry: false,
  });
}

export interface UseExternalEpisodesParams {
  baseUrl: string;
  mode?: ExternalSourceMode;
  provider: string;
  slug: string | null;
  enabled: boolean;
}

export function useExternalEpisodes({
  baseUrl,
  mode = 'local',
  provider,
  slug,
  enabled,
}: UseExternalEpisodesParams) {
  const timeoutMs = resolveExternalSourceTimeoutMs(mode);

  return useQuery({
    queryKey: externalSourceQueryKeys.episodes(baseUrl, provider, slug ?? ''),
    queryFn: ({ signal }) => getExternalEpisodes(baseUrl, slug!, provider, signal, timeoutMs),
    enabled: Boolean(enabled && baseUrl && provider && slug),
    staleTime: STALE_TIMES.EXTERNAL_EPISODES,
    retry: false,
  });
}

export interface UseExternalEpisodeSourcesParams {
  baseUrl: string;
  mode?: ExternalSourceMode;
  provider: string;
  slug: string | null;
  episodeNumber: number | null;
  enabled: boolean;
}

export function useExternalEpisodeSources({
  baseUrl,
  mode = 'local',
  provider,
  slug,
  episodeNumber,
  enabled,
}: UseExternalEpisodeSourcesParams) {
  const timeoutMs = resolveExternalSourceTimeoutMs(mode);

  return useQuery({
    queryKey: externalSourceQueryKeys.sources(baseUrl, provider, slug ?? '', episodeNumber ?? 0),
    queryFn: ({ signal }) =>
      getExternalEpisodeSources(baseUrl, slug!, episodeNumber!, provider, signal, timeoutMs),
    enabled: Boolean(
      enabled && baseUrl && provider && slug && episodeNumber !== null && episodeNumber > 0,
    ),
    staleTime: STALE_TIMES.EXTERNAL_SOURCES,
    retry: false,
  });
}
