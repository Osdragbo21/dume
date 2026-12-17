import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  type ExternalSourcePresets,
  getExternalSourcePresets,
  normalizeExternalBaseUrl,
  resolveExternalSourceBaseUrl,
} from '@/config/externalSourcePresets';
import type { ExternalProviderInfo, ExternalSourceMode } from '@/types/externalSource';

export { normalizeExternalBaseUrl };

export const EXTERNAL_SOURCE_STORAGE_KEY = 'dume-external-source-v1';
export const DEFAULT_EXTERNAL_PROVIDER_ID = 'tioanime';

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
  slugOverrides: Record<string, string>;
  setMode: (mode: ExternalSourceMode) => boolean;
  setPreferredProvider: (provider: string) => void;
  setAvailableProviders: (providers: ExternalProviderInfo[]) => void;
  setSlugOverride: (mediaKey: string, provider: string, slug: string) => void;
  clearSlugOverride: (mediaKey: string, provider: string) => void;
  disconnect: () => void;
}

const DEFAULT_STATE = {
  mode: 'off' as ExternalSourceMode,
  baseUrl: '',
  preferredProvider: DEFAULT_EXTERNAL_PROVIDER_ID,
  availableProviders: [...DEFAULT_EXTERNAL_PROVIDERS],
  slugOverrides: {} as Record<string, string>,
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
          mode: 'off',
          baseUrl: '',
          availableProviders: [...DEFAULT_EXTERNAL_PROVIDERS],
        });
      },
    }),
    {
      name: EXTERNAL_SOURCE_STORAGE_KEY,
      partialize: (state) => ({
        mode: state.mode,
        preferredProvider: state.preferredProvider,
        availableProviders: state.availableProviders,
        slugOverrides: state.slugOverrides,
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
          slugOverrides:
            persisted.slugOverrides && typeof persisted.slugOverrides === 'object'
              ? persisted.slugOverrides
              : currentState.slugOverrides,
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
    slugOverrides: {},
  });
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(EXTERNAL_SOURCE_STORAGE_KEY);
  }
}
