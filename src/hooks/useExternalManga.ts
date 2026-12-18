import { useQuery } from '@tanstack/react-query';
import { resolveExternalSourceTimeoutMs } from '@/config/externalSourcePresets';
import { STALE_TIMES, externalSourceQueryKeys } from '@/lib/queryClient';
import {
  getExternalMangaChapters,
  getExternalMangaPages,
  searchExternalManga,
} from '@/services/mediaService';
import type { ExternalSourceMode } from '@/types/externalSource';

export interface UseExternalMangaSearchParams {
  baseUrl: string;
  mode?: ExternalSourceMode;
  provider: string;
  query: string;
  enabled: boolean;
}

export function useExternalMangaSearch({
  baseUrl,
  mode = 'local',
  provider,
  query,
  enabled,
}: UseExternalMangaSearchParams) {
  const trimmedQuery = query.trim();
  const timeoutMs = resolveExternalSourceTimeoutMs(mode);

  return useQuery({
    queryKey: externalSourceQueryKeys.mangaSearch(baseUrl, provider, trimmedQuery),
    queryFn: ({ signal }) =>
      searchExternalManga(baseUrl, trimmedQuery, provider, signal, timeoutMs),
    enabled: Boolean(enabled && baseUrl && provider && trimmedQuery),
    staleTime: STALE_TIMES.EXTERNAL_MANGA_SEARCH,
    retry: false,
  });
}

export interface UseExternalMangaChaptersParams {
  baseUrl: string;
  mode?: ExternalSourceMode;
  provider: string;
  slug: string | null;
  lang: string;
  enabled: boolean;
}

export function useExternalMangaChapters({
  baseUrl,
  mode = 'local',
  provider,
  slug,
  lang,
  enabled,
}: UseExternalMangaChaptersParams) {
  const timeoutMs = resolveExternalSourceTimeoutMs(mode);

  return useQuery({
    queryKey: externalSourceQueryKeys.mangaChapters(baseUrl, provider, slug ?? '', lang),
    queryFn: ({ signal }) =>
      getExternalMangaChapters(baseUrl, slug!, provider, lang, signal, timeoutMs),
    enabled: Boolean(enabled && baseUrl && provider && slug && lang),
    staleTime: STALE_TIMES.EXTERNAL_MANGA_CHAPTERS,
    retry: false,
  });
}

export interface UseExternalMangaPagesParams {
  baseUrl: string;
  mode?: ExternalSourceMode;
  provider: string;
  chapterId: string | null;
  enabled: boolean;
}

export function useExternalMangaPages({
  baseUrl,
  mode = 'local',
  provider,
  chapterId,
  enabled,
}: UseExternalMangaPagesParams) {
  const timeoutMs = resolveExternalSourceTimeoutMs(mode);

  return useQuery({
    queryKey: externalSourceQueryKeys.mangaPages(baseUrl, provider, chapterId ?? ''),
    queryFn: ({ signal }) =>
      getExternalMangaPages(baseUrl, chapterId!, provider, signal, timeoutMs),
    enabled: Boolean(enabled && baseUrl && provider && chapterId),
    staleTime: STALE_TIMES.EXTERNAL_MANGA_PAGES,
    retry: false,
  });
}
