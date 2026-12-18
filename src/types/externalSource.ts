export type ExternalSourceMode = 'off' | 'cloud' | 'local';

export type ExternalProviderStatus = 'ok' | 'degraded' | 'maintenance';

export type ExternalDiagnosticStatus = 'ok' | 'blocked' | 'timeout' | 'maintenance' | 'error';

export interface ExternalProviderInfo {
  id: string;
  name: string;
  status?: ExternalProviderStatus;
  languages?: ExternalSourceLanguage[];
  supportsDonghua?: boolean;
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
