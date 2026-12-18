import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  type ExternalSourcePresets,
  getExternalSourcePresets,
  normalizeExternalBaseUrl,
  resolveExternalSourceBaseUrl,
} from '@/config/externalSourcePresets';
import type {
  ExternalMangaLinkedItem,
  ExternalMangaMediaPref,
  ExternalMangaProviderInfo,
  ExternalMediaPlaybackPref,
  ExternalProviderInfo,
  ExternalSourceMode,
  MangaFitMode,
  MangaReadingMode,
} from '@/types/externalSource';

export { normalizeExternalBaseUrl };

export const EXTERNAL_SOURCE_STORAGE_KEY = 'dume-external-source-v1';
export const DEFAULT_EXTERNAL_PROVIDER_ID = 'tioanime';
export const DEFAULT_EXTERNAL_MANGA_PROVIDER_ID = 'mangadex';
export const MAX_MEDIA_PLAYBACK_PREFS = 100;
export const MAX_EMBED_SANDBOX_SERVERS = 50;
export const MAX_MANGA_MEDIA_PREFS = 100;

export const DEFAULT_EXTERNAL_PROVIDERS: readonly ExternalProviderInfo[] = [
  { id: 'tioanime', name: 'TioAnime' },
  { id: 'animeflv', name: 'AnimeFLV' },
];

export function buildSlugOverrideKey(mediaKey: string, provider: string): string {
  return `${mediaKey}:${provider}`;
}

function isValidMode(value: unknown): value is ExternalSourceMode {
  return value === 'off' || value === 'cloud' || value === 'local';
}

function clampRecordEntries<T>(record: Record<string, T>, maxEntries: number): Record<string, T> {
  const keys = Object.keys(record);
  if (keys.length <= maxEntries) {
    return record;
  }
  const trimmedKeys = keys.slice(keys.length - maxEntries);
  return Object.fromEntries(trimmedKeys.map((key) => [key, record[key]!]));
}

export function sanitizeMediaPlaybackPrefs(
  raw: unknown,
  maxEntries: number = MAX_MEDIA_PLAYBACK_PREFS,
): Record<string, ExternalMediaPlaybackPref> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const sanitized: Record<string, ExternalMediaPlaybackPref> = {};
  for (const [mediaKey, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!mediaKey || !value || typeof value !== 'object') {
      continue;
    }

    const entry = value as Record<string, unknown>;
    const cleanPref: ExternalMediaPlaybackPref = {};

    if (typeof entry.provider === 'string' && entry.provider.trim()) {
      cleanPref.provider = entry.provider.trim().toLowerCase();
    }
    if (entry.language === 'SUB' || entry.language === 'DUB') {
      cleanPref.language = entry.language;
    }

    if (cleanPref.provider || cleanPref.language) {
      sanitized[mediaKey] = cleanPref;
    }
  }

  return clampRecordEntries(sanitized, maxEntries);
}

export function normalizeServerSandboxKey(server: string, url?: string): string {
  const normalizedServer = server
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, '');
  if (normalizedServer) {
    return normalizedServer;
  }

  if (typeof url === 'string' && url.trim()) {
    try {
      const parsed = new URL(url.trim());
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.hostname.toLowerCase().replace(/^www\./, '');
      }
    } catch {
      return '';
    }
  }

  return '';
}

export function sanitizeEmbedSandboxByServer(
  raw: unknown,
  maxEntries: number = MAX_EMBED_SANDBOX_SERVERS,
): Record<string, boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const sanitized: Record<string, boolean> = {};
  for (const [rawKey, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== 'boolean') {
      continue;
    }
    const cleanKey = normalizeServerSandboxKey(rawKey);
    if (!cleanKey) {
      continue;
    }
    sanitized[cleanKey] = value;
  }

  return clampRecordEntries(sanitized, maxEntries);
}

export function sanitizeMangaPrefsByMedia(
  raw: unknown,
  maxEntries: number = MAX_MANGA_MEDIA_PREFS,
): Record<string, ExternalMangaMediaPref> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const sanitized: Record<string, ExternalMangaMediaPref> = {};
  for (const [mediaKey, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!mediaKey || !value || typeof value !== 'object' || Array.isArray(value)) {
      continue;
    }

    const entry = value as Record<string, unknown>;
    const cleanPref: ExternalMangaMediaPref = {};

    if (typeof entry.provider === 'string' && entry.provider.trim()) {
      cleanPref.provider = entry.provider.trim().toLowerCase();
    }
    if (typeof entry.lang === 'string' && entry.lang.trim()) {
      cleanPref.lang = entry.lang.trim().toLowerCase();
    }
    if (
      entry.linkedByProvider &&
      typeof entry.linkedByProvider === 'object' &&
      !Array.isArray(entry.linkedByProvider)
    ) {
      const cleanLinked: Record<string, ExternalMangaLinkedItem> = {};
      for (const [rawProvider, rawItem] of Object.entries(
        entry.linkedByProvider as Record<string, unknown>,
      )) {
        const providerKey = rawProvider.trim().toLowerCase();
        if (!providerKey || !rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
          continue;
        }
        const itemRecord = rawItem as Record<string, unknown>;
        const slug = typeof itemRecord.slug === 'string' ? itemRecord.slug.trim() : '';
        const title = typeof itemRecord.title === 'string' ? itemRecord.title.trim() : '';
        if (slug) {
          cleanLinked[providerKey] = { slug, title: title || slug };
        }
      }
      if (Object.keys(cleanLinked).length > 0) {
        cleanPref.linkedByProvider = cleanLinked;
      }
    }

    if (cleanPref.provider || cleanPref.lang || cleanPref.linkedByProvider) {
      sanitized[mediaKey] = cleanPref;
    }
  }

  return clampRecordEntries(sanitized, maxEntries);
}

/**
 * Resolves the active mode and derived preset URL from persisted state.
 * Migrates legacy `{ baseUrl }` entries from v1 gracefully when they match an active preset,
 * and ensures `baseUrl` is always freshly derived from current environment presets.
 */
export function resolveHydratedMode(
  persisted: unknown,
  presets: ExternalSourcePresets = getExternalSourcePresets(),
): { mode: ExternalSourceMode; baseUrl: string } {
  if (!persisted || typeof persisted !== 'object') {
    return { mode: 'off', baseUrl: '' };
  }

  const record = persisted as Record<string, unknown>;

  if (isValidMode(record.mode)) {
    const derivedUrl = resolveExternalSourceBaseUrl(record.mode, presets);
    if (record.mode !== 'off' && !derivedUrl) {
      return { mode: 'off', baseUrl: '' };
    }
    return { mode: record.mode, baseUrl: derivedUrl };
  }

  if (typeof record.baseUrl === 'string') {
    const normalized = normalizeExternalBaseUrl(record.baseUrl);
    if (normalized) {
      if (presets.cloud && normalized === presets.cloud) {
        return { mode: 'cloud', baseUrl: presets.cloud };
      }
      if (presets.local && normalized === presets.local) {
        return { mode: 'local', baseUrl: presets.local };
      }
    }
  }

  return { mode: 'off', baseUrl: '' };
}

export interface ExternalSourceState {
  mode: ExternalSourceMode;
  baseUrl: string;
  preferredProvider: string;
  availableProviders: ExternalProviderInfo[];
  availableMangaProviders: ExternalMangaProviderInfo[];
  preferredMangaProvider: string;
  mangaReadingMode: MangaReadingMode;
  mangaFitMode: MangaFitMode;
  mangaPrefsByMedia: Record<string, ExternalMangaMediaPref>;
  slugOverrides: Record<string, string>;
  mediaPlaybackPrefs: Record<string, ExternalMediaPlaybackPref>;
  embedSandboxByServer: Record<string, boolean>;
  setMode: (mode: ExternalSourceMode) => boolean;
  setPreferredProvider: (provider: string) => void;
  setAvailableProviders: (providers: ExternalProviderInfo[]) => void;
  setAvailableMangaProviders: (providers: ExternalMangaProviderInfo[]) => void;
  setPreferredMangaProvider: (provider: string) => void;
  setMangaReadingMode: (mode: MangaReadingMode) => void;
  setMangaFitMode: (fit: MangaFitMode) => void;
  setMangaMediaPref: (mediaKey: string, pref: { provider?: string; lang?: string }) => void;
  setMangaLinkedOverride: (
    mediaKey: string,
    provider: string,
    linked: ExternalMangaLinkedItem,
  ) => void;
  clearMangaLinkedOverride: (mediaKey: string, provider: string) => void;
  setSlugOverride: (mediaKey: string, provider: string, slug: string) => void;
  clearSlugOverride: (mediaKey: string, provider: string) => void;
  setMediaPlaybackPref: (mediaKey: string, pref: ExternalMediaPlaybackPref) => void;
  setServerEmbedSandbox: (serverKey: string, enabled: boolean, url?: string) => void;
  disconnect: () => void;
}

const DEFAULT_STATE = {
  mode: 'off' as ExternalSourceMode,
  baseUrl: '',
  preferredProvider: DEFAULT_EXTERNAL_PROVIDER_ID,
  availableProviders: [...DEFAULT_EXTERNAL_PROVIDERS],
  availableMangaProviders: [] as ExternalMangaProviderInfo[],
  preferredMangaProvider: DEFAULT_EXTERNAL_MANGA_PROVIDER_ID,
  mangaReadingMode: 'cascade' as MangaReadingMode,
  mangaFitMode: 'width' as MangaFitMode,
  mangaPrefsByMedia: {} as Record<string, ExternalMangaMediaPref>,
  slugOverrides: {} as Record<string, string>,
  mediaPlaybackPrefs: {} as Record<string, ExternalMediaPlaybackPref>,
  embedSandboxByServer: {} as Record<string, boolean>,
};

export const useExternalSourceStore = create<ExternalSourceState>()(
  persist(
    (set) => ({
      ...DEFAULT_STATE,
      setMode: (nextMode) => {
        if (nextMode === 'off') {
          set({ mode: 'off', baseUrl: '' });
          return true;
        }
        const nextUrl = resolveExternalSourceBaseUrl(nextMode, getExternalSourcePresets());
        if (!nextUrl) {
          return false;
        }
        set({ mode: nextMode, baseUrl: nextUrl });
        return true;
      },
      setPreferredProvider: (provider) => {
        const trimmed = provider.trim().toLowerCase();
        if (!trimmed) {
          return;
        }
        set({ preferredProvider: trimmed });
      },
      setAvailableProviders: (providers) => {
        if (providers.length === 0) {
          return;
        }
        set((state) => {
          const hasCurrent = providers.some((p) => p.id === state.preferredProvider);
          return {
            availableProviders: providers,
            preferredProvider: hasCurrent ? state.preferredProvider : providers[0]!.id,
          };
        });
      },
      setAvailableMangaProviders: (providers) => {
        set((state) => {
          if (providers.length === 0) {
            return { availableMangaProviders: [] };
          }
          const hasCurrent = providers.some(
            (p) => p.id.trim().toLowerCase() === state.preferredMangaProvider.trim().toLowerCase(),
          );
          return {
            availableMangaProviders: providers,
            preferredMangaProvider: hasCurrent
              ? state.preferredMangaProvider
              : providers[0]!.id.trim().toLowerCase(),
          };
        });
      },
      setPreferredMangaProvider: (provider) => {
        const trimmed = provider.trim().toLowerCase();
        if (!trimmed) {
          return;
        }
        set({ preferredMangaProvider: trimmed });
      },
      setMangaReadingMode: (mangaReadingMode) => {
        set({ mangaReadingMode });
      },
      setMangaFitMode: (mangaFitMode) => {
        set({ mangaFitMode });
      },
      setMangaMediaPref: (mediaKey, pref) => {
        const trimmedKey = mediaKey.trim();
        if (!trimmedKey) {
          return;
        }
        set((state) => {
          const existing = state.mangaPrefsByMedia[trimmedKey] ?? {};
          const nextProvider =
            typeof pref.provider === 'string' && pref.provider.trim()
              ? pref.provider.trim().toLowerCase()
              : existing.provider;
          const nextLang =
            typeof pref.lang === 'string' && pref.lang.trim()
              ? pref.lang.trim().toLowerCase()
              : existing.lang;

          if (!nextProvider && !nextLang && !existing.linkedByProvider) {
            return state;
          }

          const mergedPref: ExternalMangaMediaPref = {
            ...(nextProvider ? { provider: nextProvider } : {}),
            ...(nextLang ? { lang: nextLang } : {}),
            ...(existing.linkedByProvider ? { linkedByProvider: existing.linkedByProvider } : {}),
          };

          const reordered = { ...state.mangaPrefsByMedia };
          delete reordered[trimmedKey];
          reordered[trimmedKey] = mergedPref;

          return {
            mangaPrefsByMedia: clampRecordEntries(reordered, MAX_MANGA_MEDIA_PREFS),
          };
        });
      },
      setMangaLinkedOverride: (mediaKey, provider, linked) => {
        const trimmedKey = mediaKey.trim();
        const providerKey = provider.trim().toLowerCase();
        const slug = linked.slug.trim();
        const title = linked.title.trim() || slug;
        if (!trimmedKey || !providerKey || !slug) {
          return;
        }
        set((state) => {
          const existing = state.mangaPrefsByMedia[trimmedKey] ?? {};
          const nextLinkedByProvider = {
            ...(existing.linkedByProvider ?? {}),
            [providerKey]: { slug, title },
          };
          const mergedPref: ExternalMangaMediaPref = {
            ...existing,
            linkedByProvider: nextLinkedByProvider,
          };

          const reordered = { ...state.mangaPrefsByMedia };
          delete reordered[trimmedKey];
          reordered[trimmedKey] = mergedPref;

          return {
            mangaPrefsByMedia: clampRecordEntries(reordered, MAX_MANGA_MEDIA_PREFS),
          };
        });
      },
      clearMangaLinkedOverride: (mediaKey, provider) => {
        const trimmedKey = mediaKey.trim();
        const providerKey = provider.trim().toLowerCase();
        if (!trimmedKey || !providerKey) {
          return;
        }
        set((state) => {
          const existing = state.mangaPrefsByMedia[trimmedKey];
          if (!existing?.linkedByProvider || !(providerKey in existing.linkedByProvider)) {
            return state;
          }
          const nextLinkedByProvider = { ...existing.linkedByProvider };
          delete nextLinkedByProvider[providerKey];

          const nextPrefs = { ...state.mangaPrefsByMedia };
          const hasRemainingLinked = Object.keys(nextLinkedByProvider).length > 0;
          if (!hasRemainingLinked && !existing.provider && !existing.lang) {
            delete nextPrefs[trimmedKey];
          } else {
            nextPrefs[trimmedKey] = {
              ...(existing.provider ? { provider: existing.provider } : {}),
              ...(existing.lang ? { lang: existing.lang } : {}),
              ...(hasRemainingLinked ? { linkedByProvider: nextLinkedByProvider } : {}),
            };
          }

          return { mangaPrefsByMedia: nextPrefs };
        });
      },
      setSlugOverride: (mediaKey, provider, slug) => {
        const trimmedSlug = slug.trim();
        if (!mediaKey || !provider || !trimmedSlug) {
          return;
        }
        const key = buildSlugOverrideKey(mediaKey, provider);
        set((state) => ({
          slugOverrides: {
            ...state.slugOverrides,
            [key]: trimmedSlug,
          },
        }));
      },
      clearSlugOverride: (mediaKey, provider) => {
        const key = buildSlugOverrideKey(mediaKey, provider);
        set((state) => {
          if (!(key in state.slugOverrides)) {
            return state;
          }
          const next = { ...state.slugOverrides };
          delete next[key];
          return { slugOverrides: next };
        });
      },
      setMediaPlaybackPref: (mediaKey, pref) => {
        const trimmedKey = mediaKey.trim();
        if (!trimmedKey) {
          return;
        }

        set((state) => {
          const existing = state.mediaPlaybackPrefs[trimmedKey] ?? {};
          const nextProvider =
            typeof pref.provider === 'string' && pref.provider.trim()
              ? pref.provider.trim().toLowerCase()
              : existing.provider;
          const nextLanguage =
            pref.language === 'SUB' || pref.language === 'DUB' ? pref.language : existing.language;

          if (!nextProvider && !nextLanguage) {
            return state;
          }

          const mergedPref: ExternalMediaPlaybackPref = {
            ...(nextProvider ? { provider: nextProvider } : {}),
            ...(nextLanguage ? { language: nextLanguage } : {}),
          };

          const reordered = { ...state.mediaPlaybackPrefs };
          delete reordered[trimmedKey];
          reordered[trimmedKey] = mergedPref;

          return {
            mediaPlaybackPrefs: clampRecordEntries(reordered, MAX_MEDIA_PLAYBACK_PREFS),
          };
        });
      },
      setServerEmbedSandbox: (serverKey, enabled, url) => {
        const cleanKey = normalizeServerSandboxKey(serverKey, url);
        if (!cleanKey) {
          return;
        }
        set((state) => {
          const reordered = { ...state.embedSandboxByServer };
          delete reordered[cleanKey];
          reordered[cleanKey] = Boolean(enabled);
          return {
            embedSandboxByServer: clampRecordEntries(reordered, MAX_EMBED_SANDBOX_SERVERS),
          };
        });
      },
      disconnect: () => {
        set({
          mode: 'off',
          baseUrl: '',
          availableProviders: [...DEFAULT_EXTERNAL_PROVIDERS],
          availableMangaProviders: [],
        });
      },
    }),
    {
      name: EXTERNAL_SOURCE_STORAGE_KEY,
      partialize: (state) => ({
        mode: state.mode,
        preferredProvider: state.preferredProvider,
        availableProviders: state.availableProviders,
        availableMangaProviders: state.availableMangaProviders,
        preferredMangaProvider: state.preferredMangaProvider,
        mangaReadingMode: state.mangaReadingMode,
        mangaFitMode: state.mangaFitMode,
        mangaPrefsByMedia: state.mangaPrefsByMedia,
        slugOverrides: state.slugOverrides,
        mediaPlaybackPrefs: state.mediaPlaybackPrefs,
        embedSandboxByServer: state.embedSandboxByServer,
      }),
      merge: (persistedState, currentState) => {
        const { mode, baseUrl } = resolveHydratedMode(persistedState);
        const persisted =
          persistedState && typeof persistedState === 'object'
            ? (persistedState as Partial<ExternalSourceState>)
            : {};

        return {
          ...currentState,
          preferredProvider:
            typeof persisted.preferredProvider === 'string' && persisted.preferredProvider.trim()
              ? persisted.preferredProvider.trim().toLowerCase()
              : currentState.preferredProvider,
          availableProviders:
            Array.isArray(persisted.availableProviders) && persisted.availableProviders.length > 0
              ? persisted.availableProviders
              : currentState.availableProviders,
          availableMangaProviders: Array.isArray(persisted.availableMangaProviders)
            ? persisted.availableMangaProviders
            : currentState.availableMangaProviders,
          preferredMangaProvider:
            typeof persisted.preferredMangaProvider === 'string' &&
            persisted.preferredMangaProvider.trim()
              ? persisted.preferredMangaProvider.trim().toLowerCase()
              : currentState.preferredMangaProvider,
          mangaReadingMode:
            persisted.mangaReadingMode === 'cascade' || persisted.mangaReadingMode === 'single'
              ? persisted.mangaReadingMode
              : currentState.mangaReadingMode,
          mangaFitMode:
            persisted.mangaFitMode === 'width' || persisted.mangaFitMode === 'contain'
              ? persisted.mangaFitMode
              : currentState.mangaFitMode,
          mangaPrefsByMedia: sanitizeMangaPrefsByMedia(persisted.mangaPrefsByMedia),
          slugOverrides:
            persisted.slugOverrides && typeof persisted.slugOverrides === 'object'
              ? persisted.slugOverrides
              : currentState.slugOverrides,
          mediaPlaybackPrefs: sanitizeMediaPlaybackPrefs(persisted.mediaPlaybackPrefs),
          embedSandboxByServer: sanitizeEmbedSandboxByServer(persisted.embedSandboxByServer),
          mode,
          baseUrl,
        };
      },
    },
  ),
);

export function resetExternalSourceStore(): void {
  useExternalSourceStore.setState({
    mode: 'off',
    baseUrl: '',
    preferredProvider: DEFAULT_EXTERNAL_PROVIDER_ID,
    availableProviders: [...DEFAULT_EXTERNAL_PROVIDERS],
    availableMangaProviders: [],
    preferredMangaProvider: DEFAULT_EXTERNAL_MANGA_PROVIDER_ID,
    mangaReadingMode: 'cascade',
    mangaFitMode: 'width',
    mangaPrefsByMedia: {},
    slugOverrides: {},
    mediaPlaybackPrefs: {},
    embedSandboxByServer: {},
  });
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(EXTERNAL_SOURCE_STORAGE_KEY);
  }
}
