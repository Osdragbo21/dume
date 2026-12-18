import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Toast, type ToastMessage } from '@/components/ui/Toast';
import { useDebounce } from '@/hooks/useDebounce';
import { useDiscoverMedia } from '@/hooks/useDiscoverMedia';
import { formatTrackStatus } from '@/lib/media';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { TrackStatus } from '@/types/library';
import type { MediaReleaseStatus, MediaSort, MediaSummary } from '@/types/media';
import { DiscoverResults } from './DiscoverResults';
import { DiscoverToolbar } from './DiscoverToolbar';
import {
  DEFAULT_DISCOVER_URL_STATE,
  type DiscoverCategoryFilter,
  type DiscoverUrlState,
  type DiscoverViewMode,
  buildDiscoverSearchParams,
  hasActiveDiscoverFilters,
  parseDiscoverSearchParams,
} from './discoverSearchParams';

export default function DiscoverPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlState = useMemo(() => parseDiscoverSearchParams(searchParams), [searchParams]);

  const [searchInput, setSearchInput] = useState(urlState.q);
  const lastSyncedQueryRef = useRef(urlState.q);
  const debouncedSearch = useDebounce(searchInput, 400);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);
  const upsertMediaEntry = useLibraryStore((state) => state.upsertMediaEntry);
  const removeEntry = useLibraryStore((state) => state.removeEntry);

  // Sincroniza el input si la URL cambia externamente (Limpiar filtros o botón Atrás)
  useEffect(() => {
    if (urlState.q !== lastSyncedQueryRef.current) {
      lastSyncedQueryRef.current = urlState.q;
      setSearchInput(urlState.q);
    }
  }, [urlState.q]);

  // Sincroniza la búsqueda debounced hacia la URL sin ensuciar el historial
  useEffect(() => {
    if (debouncedSearch !== searchInput) {
      return;
    }
    const normalized = debouncedSearch.trim();
    if (normalized !== urlState.q) {
      lastSyncedQueryRef.current = normalized;
      setSearchParams(
        buildDiscoverSearchParams({
          ...urlState,
          q: normalized,
          ...(normalized ? { studioId: null, studioName: '' } : {}),
        }),
        {
          replace: true,
        },
      );
    }
  }, [debouncedSearch, searchInput, urlState, setSearchParams]);

  const updateUrlState = useCallback(
    (patch: Partial<DiscoverUrlState>, replace = false) => {
      const nextState: DiscoverUrlState = {
        ...urlState,
        q: searchInput.trim(),
        ...patch,
      };
      lastSyncedQueryRef.current = nextState.q;
      setSearchParams(buildDiscoverSearchParams(nextState), { replace });
    },
    [urlState, searchInput, setSearchParams],
  );

  const handleClearFilters = useCallback(() => {
    lastSyncedQueryRef.current = '';
    setSearchInput('');
    setSearchParams(buildDiscoverSearchParams(DEFAULT_DISCOVER_URL_STATE), { replace: true });
  }, [setSearchParams]);

  const activeFilters = hasActiveDiscoverFilters({ ...urlState, q: searchInput });

  const {
    items,
    totalCount,
    studioName: resolvedStudioName,
    hasNextPage,
    isLoading,
    isError,
    error,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
  } = useDiscoverMedia({
    search: debouncedSearch.trim() || undefined,
    category: urlState.category,
    genre: urlState.genre || undefined,
    releaseStatus: urlState.status || undefined,
    sort: urlState.sort,
    studioId: urlState.studioId,
  });

  const handleQuickAdd = useCallback(
    async (
      media: MediaSummary,
      status: Extract<TrackStatus, 'ACTIVE' | 'PLANNED'>,
      title: string,
    ) => {
      try {
        await upsertMediaEntry({ media, status });
        const statusLabel = formatTrackStatus(status, media.category);
        setToast({
          id: `${media.key}-${Date.now()}`,
          message: `«${title}» añadido como ${statusLabel}`,
          variant: 'success',
          actionLabel: 'Deshacer',
          onAction: () => {
            void removeEntry(media.key);
          },
        });
      } catch {
        setToast({
          id: `error-${media.key}-${Date.now()}`,
          message: `No se pudo añadir «${title}» a tu biblioteca.`,
          variant: 'warning',
        });
      }
    },
    [upsertMediaEntry, removeEntry],
  );

  const handleDismissToast = useCallback(() => {
    setToast(null);
  }, []);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Descubrir"
        subtitle="Explora tendencias, temporadas y rankings unificados de Anime, Donghua y Manga desde AniList."
        badge={
          totalCount > 0 ? (
            <Badge variant="accent">{totalCount.toLocaleString('es-ES')} títulos</Badge>
          ) : (
            <Badge variant="accent">Catálogo AniList</Badge>
          )
        }
      />

      <DiscoverToolbar
        urlState={urlState}
        searchInput={searchInput}
        resolvedStudioName={resolvedStudioName}
        hasActiveFilters={activeFilters}
        onSearchInputChange={setSearchInput}
        onCategoryChange={(category: DiscoverCategoryFilter) =>
          updateUrlState({ category, studioId: null, studioName: '' })
        }
        onGenreChange={(genre: string) => updateUrlState({ genre, studioId: null, studioName: '' })}
        onStatusChange={(status: MediaReleaseStatus | '') =>
          updateUrlState({ status, studioId: null, studioName: '' })
        }
        onSortChange={(sort: MediaSort) => updateUrlState({ sort, studioId: null, studioName: '' })}
        onViewChange={(view: DiscoverViewMode) => updateUrlState({ view }, true)}
        onClearStudio={() => updateUrlState({ studioId: null, studioName: '' })}
        onClearFilters={handleClearFilters}
      />

      <DiscoverResults
        items={items}
        view={urlState.view}
        titleLanguage={titleLanguage}
        isLoading={isLoading}
        isError={isError}
        error={error}
        hasNextPage={Boolean(hasNextPage)}
        isFetchingNextPage={isFetchingNextPage}
        onRetry={() => {
          void refetch();
        }}
        onClearFilters={handleClearFilters}
        onLoadMore={() => {
          void fetchNextPage();
        }}
        onQuickAdd={(media, status, title) => {
          void handleQuickAdd(media, status, title);
        }}
      />

      <Toast toast={toast} onDismiss={handleDismissToast} />
    </PageContainer>
  );
}
