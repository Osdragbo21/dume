import { useEffect } from 'react';
import { resolveExternalSourceTimeoutMs } from '@/config/externalSourcePresets';
import { checkExternalSourceHealth } from '@/services/mediaService';
import { useExternalSourceStore } from '@/stores/useExternalSourceStore';

const hydratedScopes = new Set<string>();

export function resetMangaHydrationCache(): void {
  hydratedScopes.clear();
}

/**
 * Performs a single lightweight /api/health refresh per session/endpoint when an external
 * source is already active in localStorage but `availableMangaProviders` is empty after upgrade.
 */
export function useExternalMangaHydration(): void {
  const mode = useExternalSourceStore((state) => state.mode);
  const baseUrl = useExternalSourceStore((state) => state.baseUrl);
  const mangaCount = useExternalSourceStore((state) => state.availableMangaProviders.length);
  const setAvailableProviders = useExternalSourceStore((state) => state.setAvailableProviders);
  const setAvailableMangaProviders = useExternalSourceStore(
    (state) => state.setAvailableMangaProviders,
  );

  useEffect(() => {
    if (mode === 'off' || !baseUrl || mangaCount > 0) {
      return;
    }

    const scopeKey = `${mode}:${baseUrl}`;
    if (hydratedScopes.has(scopeKey)) {
      return;
    }
    hydratedScopes.add(scopeKey);

    const controller = new AbortController();
    void checkExternalSourceHealth(baseUrl, controller.signal, resolveExternalSourceTimeoutMs(mode))
      .then((health) => {
        if (controller.signal.aborted) {
          return;
        }
        if (health.providers.length > 0) {
          setAvailableProviders(health.providers);
        }
        if (health.mangaProviders && health.mangaProviders.length > 0) {
          setAvailableMangaProviders(health.mangaProviders);
        }
      })
      .catch(() => {
        // Silent best-effort hydration; Settings remains available for manual diagnostics.
      });

    return () => {
      controller.abort();
    };
  }, [mode, baseUrl, mangaCount, setAvailableProviders, setAvailableMangaProviders]);
}
