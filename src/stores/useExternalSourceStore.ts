import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ExternalProviderInfo } from '@/types/externalSource';

export const EXTERNAL_SOURCE_STORAGE_KEY = 'dume-external-source-v1';
export const DEFAULT_EXTERNAL_PROVIDER_ID = 'tioanime';

export const DEFAULT_EXTERNAL_PROVIDERS: readonly ExternalProviderInfo[] = [
  { id: 'tioanime', name: 'TioAnime' },
  { id: 'animeflv', name: 'AnimeFLV' },
];

/**
 * Normalizes a user-supplied microservice base URL.
 * Accepts only `http:` or `https:` URLs without embedded credentials and strips trailing slashes.
 * Returns `''` when cleared, or `null` if invalid.
 */
export function normalizeExternalBaseUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function buildSlugOverrideKey(mediaKey: string, provider: string): string {
  return `${mediaKey}:${provider}`;
}

/**
 * Detects whether a configured `http:` external source will likely be blocked as Mixed Content
 * because the app itself is served over `https:` and the host is not local loopback.
 */
export function isMixedContentRisk(
  rawUrl: string,
  currentProtocol: string | undefined = typeof window !== 'undefined'
    ? window.location.protocol
    : undefined,
): boolean {
  if (currentProtocol !== 'https:') {
    return false;
  }

  const normalized = normalizeExternalBaseUrl(rawUrl);
  if (!normalized) {
    return false;
  }

  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return host !== 'localhost' && host !== '127.0.0.1' && host !== '[::1]' && host !== '::1';
  } catch {
    return false;
  }
}

export interface ExternalSourceState {
  baseUrl: string;
  preferredProvider: string;
  availableProviders: ExternalProviderInfo[];
  slugOverrides: Record<string, string>;
  setBaseUrl: (rawUrl: string) => boolean;
  setPreferredProvider: (provider: string) => void;
  setAvailableProviders: (providers: ExternalProviderInfo[]) => void;
  setSlugOverride: (mediaKey: string, provider: string, slug: string) => void;
  clearSlugOverride: (mediaKey: string, provider: string) => void;
  disconnect: () => void;
}

const DEFAULT_STATE = {
  baseUrl: '',
  preferredProvider: DEFAULT_EXTERNAL_PROVIDER_ID,
  availableProviders: [...DEFAULT_EXTERNAL_PROVIDERS],
  slugOverrides: {} as Record<string, string>,
};

export const useExternalSourceStore = create<ExternalSourceState>()(
  persist(
    (set) => ({
      ...DEFAULT_STATE,
      setBaseUrl: (rawUrl) => {
        const normalized = normalizeExternalBaseUrl(rawUrl);
        if (normalized === null) {
          return false;
        }
        set({ baseUrl: normalized });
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
      disconnect: () => {
        set({
          baseUrl: '',
          availableProviders: [...DEFAULT_EXTERNAL_PROVIDERS],
        });
      },
    }),
    {
      name: EXTERNAL_SOURCE_STORAGE_KEY,
      partialize: (state) => ({
        baseUrl: state.baseUrl,
        preferredProvider: state.preferredProvider,
        availableProviders: state.availableProviders,
        slugOverrides: state.slugOverrides,
      }),
    },
  ),
);

export function resetExternalSourceStore(): void {
  useExternalSourceStore.setState({
    baseUrl: '',
    preferredProvider: DEFAULT_EXTERNAL_PROVIDER_ID,
    availableProviders: [...DEFAULT_EXTERNAL_PROVIDERS],
    slugOverrides: {},
  });
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(EXTERNAL_SOURCE_STORAGE_KEY);
  }
}
