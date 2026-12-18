export type ExternalSourceMode = 'off' | 'cloud' | 'local';

export type ExternalProviderStatus = 'ok' | 'degraded' | 'maintenance';

export type ExternalDiagnosticStatus = 'ok' | 'blocked' | 'timeout' | 'maintenance' | 'error';

export type MangaReadingMode = 'cascade' | 'single';

export type MangaFitMode = 'width' | 'contain';

export interface ExternalProviderInfo {
  id: string;
  name: string;
  status?: ExternalProviderStatus;
  languages?: ExternalSourceLanguage[];
  supportsDonghua?: boolean;
}

export interface ExternalMangaProviderInfo {
  id: string;
  name: string;
  status?: ExternalProviderStatus;
  languages?: string[];
}

export interface ExternalProviderDiagnostic {
  id: string;
  name: string;
  status: ExternalDiagnosticStatus;
  httpStatus: number | null;
  latencyMs: number | null;
  message?: string | null;
}

export interface ExternalDiagnosticsResponse {
  ok: boolean;
  checkedAt?: string;
  providers: ExternalProviderDiagnostic[];
}

export interface ExternalHealthResponse {
  ok: boolean;
  name: string;
  version: string;
  providers: ExternalProviderInfo[];
  mangaProviders?: ExternalMangaProviderInfo[];
}

export interface ExternalMangaSearchItem {
  slug: string;
  title: string;
  altTitles?: string[];
  type: string;
  coverUrl: string | null;
  provider: string;
}

export interface ExternalMangaSearchResponse {
  query: string;
  provider: string;
  results: ExternalMangaSearchItem[];
}

export interface ExternalMangaChapterItem {
  id: string;
  number: number;
  label: string;
  title: string | null;
  lang: string;
  pages: number | null;
  publishedAt: string | null;
  volume?: string | null;
  scanlator?: string | null;
  url?: string | null;
}

export interface ExternalMangaChaptersResponse {
  slug: string;
  provider: string;
  lang: string;
  chapters: ExternalMangaChapterItem[];
}

export interface ExternalMangaPageItem {
  index: number;
  url: string;
  requiresProxy: boolean;
  width?: number | null;
  height?: number | null;
}

export interface ExternalMangaPagesResponse {
  chapterId: string;
  provider: string;
  pages: ExternalMangaPageItem[];
}

export interface ExternalMangaLinkedItem {
  slug: string;
  title: string;
}

export interface ExternalMangaMediaPref {
  provider?: string;
  lang?: string;
  linkedByProvider?: Record<string, ExternalMangaLinkedItem>;
}

export interface ExternalMangaMatchResult {
  item: ExternalMangaSearchItem;
  score: number;
}

export interface ExternalSearchItem {
  slug: string;
  title: string;
  type: string;
  coverUrl: string | null;
  provider: string;
}

export interface ExternalSearchResponse {
  query: string;
  provider: string;
  results: ExternalSearchItem[];
}

export interface ExternalEpisodeItem {
  number: number;
  url: string | null;
}

export interface ExternalEpisodesResponse {
  slug: string;
  provider: string;
  episodes: ExternalEpisodeItem[];
}

export type ExternalSourceKind = 'hls' | 'mp4' | 'embed';

export type ExternalSourceLanguage = 'SUB' | 'DUB';

export interface ExternalVideoSource {
  server: string;
  kind: ExternalSourceKind;
  url: string;
  language: ExternalSourceLanguage;
  priority: number;
}

export interface ExternalSourcesResponse {
  slug: string;
  episode: number;
  provider: string;
  sources: ExternalVideoSource[];
}

export interface ExternalMatchResult {
  item: ExternalSearchItem;
  score: number;
}

export interface ExternalMediaPlaybackPref {
  provider?: string;
  language?: ExternalSourceLanguage;
}
