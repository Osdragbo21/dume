import { BarChart3, BookmarkCheck, Layers, LayoutGrid, List, SearchX } from 'lucide-react';
import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { MediaListRow } from '@/components/media/MediaListRow';
import { PosterCard } from '@/components/media/PosterCard';
import { CategoryBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListRowSkeleton, MediaCardSkeleton, Skeleton } from '@/components/ui/Skeleton';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { Toast, type ToastMessage } from '@/components/ui/Toast';
import {
  formatCountLabel,
  formatMediaFormat,
  formatReleaseStatus,
  formatTrackStatus,
  getMediaDetailPath,
  getPreferredTitle,
} from '@/lib/media';
import { useLibraryStore, type UpsertMediaEntryInput } from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { LibraryEntry } from '@/types/library';
import { CollectionFilterBar } from './CollectionFilterBar';
import { CollectionFormModal, type CollectionModalState } from './CollectionFormModal';
import { LibraryCardActions } from './LibraryCardActions';
import { LibraryEditModal } from './LibraryEditModal';
import { LibraryToolbar } from './LibraryToolbar';
import {
  countEntriesByCategory,
  filterAndSortLibraryEntries,
  type LibraryCategoryTab,
  type LibrarySortOption,
  type LibraryStatusFilter,
} from './libraryFilters';

const LibraryStatsView = lazy(() => import('./LibraryStatsView'));

type LibraryViewTab = 'catalog' | 'stats';

function StatsViewFallback() {
  return (
    <div aria-label="Cargando estadísticas" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, idx) => (
          <Skeleton key={idx} rounded="xl" className="h-28 w-full" />
        ))}
      </div>
      <Skeleton rounded="xl" className="h-64 w-full" />
    </div>
  );
}

export default function LibraryPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: LibraryViewTab =
    searchParams.get('vista') === 'estadisticas' ? 'stats' : 'catalog';

  const [category, setCategory] = useState<LibraryCategoryTab>('ALL');
  const [status, setStatus] = useState<LibraryStatusFilter>('ALL');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<LibrarySortOption>('RECENT');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [collectionModal, setCollectionModal] = useState<CollectionModalState | null>(null);
  const [editingEntry, setEditingEntry] = useState<LibraryEntry | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const entriesMap = useLibraryStore((state) => state.entries);
  const collectionsMap = useLibraryStore((state) => state.collections);
  const isHydrated = useLibraryStore((state) => state.isHydrated);
  const isLoading = useLibraryStore((state) => state.isLoading);
  const incrementProgress = useLibraryStore((state) => state.incrementProgress);
  const restoreEntry = useLibraryStore((state) => state.restoreEntry);
  const upsertMediaEntry = useLibraryStore((state) => state.upsertMediaEntry);
  const toggleFavorite = useLibraryStore((state) => state.toggleFavorite);
  const removeEntry = useLibraryStore((state) => state.removeEntry);
  const createCollection = useLibraryStore((state) => state.createCollection);
  const updateCollection = useLibraryStore((state) => state.updateCollection);
  const deleteCollection = useLibraryStore((state) => state.deleteCollection);

  const defaultLibraryView = usePreferencesStore((state) => state.defaultLibraryView);
  const setDefaultLibraryView = usePreferencesStore((state) => state.setDefaultLibraryView);
  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);

  const allEntries = useMemo(() => Object.values(entriesMap), [entriesMap]);
  const allCollections = useMemo(
    () =>
      Object.values(collectionsMap)
        .filter((collection) => collection.deletedAt === null)
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [collectionsMap],
  );

  const activeSelectedCollection =
    selectedCollectionId !== null ? (collectionsMap[selectedCollectionId] ?? null) : null;

  const activeCollectionMediaKeys = useMemo(() => {
    if (!activeSelectedCollection) {
      return null;
    }
    const activeKeys = new Set<string>();
    for (const key of activeSelectedCollection.mediaKeys) {
      const entry = entriesMap[key];
      if (entry && entry.deletedAt === null) {
        activeKeys.add(key);
      }
    }
    return activeKeys;
  }, [activeSelectedCollection, entriesMap]);

  const categoryCounts = useMemo(() => countEntriesByCategory(allEntries), [allEntries]);

  const visibleEntries = useMemo(
    () =>
      filterAndSortLibraryEntries(allEntries, {
        category,
        status,
        query,
        sort,
        titleLanguage,
        collectionMediaKeys: activeCollectionMediaKeys,
      }),
    [allEntries, category, status, query, sort, titleLanguage, activeCollectionMediaKeys],
  );

  const hasActiveFilters =
    category !== 'ALL' ||
    status !== 'ALL' ||
    query.trim().length > 0 ||
    sort !== 'RECENT' ||
    activeSelectedCollection !== null;

  const handleTabChange = useCallback(
    (nextTab: LibraryViewTab) => {
      const nextParams = new URLSearchParams(searchParams);
      if (nextTab === 'stats') {
        nextParams.set('vista', 'estadisticas');
      } else {
        nextParams.delete('vista');
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleClearFilters = useCallback(() => {
    setCategory('ALL');
    setStatus('ALL');
    setQuery('');
    setSort('RECENT');
    setSelectedCollectionId(null);
  }, []);

  const handleIncrement = useCallback(
    async (entry: LibraryEntry, title: string) => {
      const result = await incrementProgress(entry.id);
      if (!result) return;
      const prefix = entry.category === 'MANGA' ? 'Cap.' : 'Ep.';
      setToast({
        id: `inc-${entry.id}-${Date.now()}`,
        message: result.autoCompleted
          ? `¡Completaste «${title}» (${prefix} ${result.updated.progress})!`
          : `«${title}» actualizado a ${prefix} ${result.updated.progress}`,
        variant: 'success',
        actionLabel: 'Deshacer',
        onAction: () => {
          void restoreEntry(result.previous);
        },
      });
    },
    [incrementProgress, restoreEntry],
  );

  const handleRemove = useCallback(
    async (entry: LibraryEntry) => {
      const title = getPreferredTitle(entry.snapshot.titles, titleLanguage);
      const removed = await removeEntry(entry.id);
      if (!removed) return;
      setToast({
        id: `rem-${entry.id}-${Date.now()}`,
        message: `«${title}» eliminado de tu biblioteca`,
        variant: 'info',
        actionLabel: 'Deshacer',
        onAction: () => {
          void restoreEntry(removed);
        },
      });
    },
    [removeEntry, restoreEntry, titleLanguage],
  );

  const handleSaveEdit = useCallback(
    async (input: UpsertMediaEntryInput) => {
      await upsertMediaEntry(input);
      const title = getPreferredTitle(input.media.titles, titleLanguage);
      setToast({
        id: `edit-${input.media.key}-${Date.now()}`,
        message: `Cambios guardados en «${title}»`,
        variant: 'success',
      });
    },
    [upsertMediaEntry, titleLanguage],
  );

  const mainTabs: readonly TabItem<LibraryViewTab>[] = [
    {
      value: 'catalog',
      label: 'Catálogo',
      badge: allEntries.length,
      icon: <Layers className="size-3.5" aria-hidden="true" />,
    },
    {
      value: 'stats',
      label: 'Estadísticas',
      icon: <BarChart3 className="size-3.5" aria-hidden="true" />,
    },
  ];

  const showInitialSkeleton = !isHydrated && isLoading;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Mi Biblioteca"
        subtitle="Organiza tus Anime, Donghua y Manga con colecciones personalizadas y estadísticas locales."
        badge={
          activeTab === 'catalog' && category !== 'ALL' ? (
            <CategoryBadge category={category} />
          ) : undefined
        }
        actions={
          activeTab === 'catalog' ? (
            <div
              className="flex items-center gap-1.5"
              role="group"
              aria-label="Vista de biblioteca"
            >
              <Button
                size="sm"
                variant={defaultLibraryView === 'grid' ? 'primary' : 'secondary'}
                aria-pressed={defaultLibraryView === 'grid'}
                leftIcon={<LayoutGrid className="size-3.5" aria-hidden="true" />}
                onClick={() => setDefaultLibraryView('grid')}
              >
                Cuadrícula
              </Button>
              <Button
                size="sm"
                variant={defaultLibraryView === 'list' ? 'primary' : 'secondary'}
                aria-pressed={defaultLibraryView === 'list'}
                leftIcon={<List className="size-3.5" aria-hidden="true" />}
                onClick={() => setDefaultLibraryView('list')}
              >
                Lista
              </Button>
            </div>
          ) : undefined
        }
      />

      <Tabs
        items={mainTabs}
        value={activeTab}
        onChange={handleTabChange}
        layoutId="library-main-tabs"
        ariaLabel="Secciones de Mi Biblioteca"
      />

      {activeTab === 'stats' ? (
        <Suspense fallback={<StatsViewFallback />}>
          <LibraryStatsView entries={allEntries} onExploreCatalog={() => navigate('/descubrir')} />
        </Suspense>
      ) : (
        <>
          <CollectionFilterBar
            collections={allCollections}
            entriesById={entriesMap}
            selectedCollectionId={activeSelectedCollection?.id ?? null}
            onSelectCollection={setSelectedCollectionId}
            onCreateCollection={() => setCollectionModal({ mode: 'create' })}
            onEditCollection={(col) => setCollectionModal({ mode: 'edit', collection: col })}
            onDeleteCollection={(col) => setCollectionModal({ mode: 'delete', collection: col })}
          />

          <LibraryToolbar
            category={category}
            categoryCounts={categoryCounts}
            status={status}
            query={query}
            sort={sort}
            hasActiveFilters={hasActiveFilters}
            onCategoryChange={setCategory}
            onStatusChange={setStatus}
            onQueryChange={setQuery}
            onSortChange={setSort}
            onClearFilters={handleClearFilters}
          />

          {showInitialSkeleton ? (
            defaultLibraryView === 'grid' ? (
              <div
                aria-label="Cargando biblioteca"
                className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
              >
                {Array.from({ length: 6 }, (_, idx) => (
                  <MediaCardSkeleton key={idx} />
                ))}
              </div>
            ) : (
              <div aria-label="Cargando biblioteca" className="space-y-2.5">
                {Array.from({ length: 4 }, (_, idx) => (
                  <ListRowSkeleton key={idx} />
                ))}
              </div>
            )
          ) : allEntries.length === 0 ? (
            <EmptyState
              icon={<BookmarkCheck className="size-7" aria-hidden="true" />}
              title="Tu biblioteca está vacía"
              description="Explora el catálogo de AniList y añade tus Anime, Donghua y Manga para seguir su progreso incluso sin conexión."
              actionLabel="Explorar catálogo"
              onAction={() => navigate('/descubrir')}
            />
          ) : visibleEntries.length === 0 ? (
            <EmptyState
              icon={<SearchX className="size-7" aria-hidden="true" />}
              title="Sin coincidencias en tu biblioteca"
              description="Ningún título coincide con los filtros o colección seleccionada."
              actionLabel="Limpiar filtros"
              onAction={handleClearFilters}
            />
          ) : defaultLibraryView === 'grid' ? (
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {visibleEntries.map((entry) => {
                const title = getPreferredTitle(entry.snapshot.titles, titleLanguage);
                return (
                  <PosterCard
                    key={entry.id}
                    className="w-full sm:w-full"
                    category={entry.category}
                    title={title}
                    subtitle={`${formatMediaFormat(entry.snapshot.format)} · ${formatCountLabel(entry.snapshot)}`}
                    score={entry.score ? Math.round(entry.score * 10) : entry.snapshot.averageScore}
                    imageUrl={
                      entry.snapshot.coverImage.extraLarge || entry.snapshot.coverImage.large
                    }
                    to={getMediaDetailPath(entry.category, entry.anilistId)}
                    footerSlot={
                      <LibraryCardActions
                        entry={entry}
                        title={title}
                        compact
                        onIncrement={(target, label) => {
                          void handleIncrement(target, label);
                        }}
                        onToggleFavorite={(target) => {
                          void toggleFavorite(target.id);
                        }}
                        onEdit={setEditingEntry}
                      />
                    }
                  />
                );
              })}
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleEntries.map((entry, index) => {
                const title = getPreferredTitle(entry.snapshot.titles, titleLanguage);
                return (
                  <MediaListRow
                    key={entry.id}
                    rank={index + 1}
                    category={entry.category}
                    title={title}
                    genres={entry.snapshot.genres}
                    score={entry.score ? Math.round(entry.score * 10) : entry.snapshot.averageScore}
                    popularityLabel={entry.score ? `Tu nota: ${entry.score}/10` : 'Catálogo'}
                    formatLabel={formatMediaFormat(entry.snapshot.format)}
                    countLabel={formatCountLabel(entry.snapshot)}
                    seasonLabel={formatTrackStatus(entry.status, entry.category)}
                    statusLabel={formatReleaseStatus(entry.snapshot.releaseStatus)}
                    imageUrl={
                      entry.snapshot.coverImage.large || entry.snapshot.coverImage.extraLarge
                    }
                    to={getMediaDetailPath(entry.category, entry.anilistId)}
                    actionSlot={
                      <LibraryCardActions
                        entry={entry}
                        title={title}
                        onIncrement={(target, label) => {
                          void handleIncrement(target, label);
                        }}
                        onToggleFavorite={(target) => {
                          void toggleFavorite(target.id);
                        }}
                        onEdit={setEditingEntry}
                      />
                    }
                  />
                );
              })}
            </div>
          )}
        </>
      )}

      <LibraryEditModal
        entry={editingEntry}
        title={editingEntry ? getPreferredTitle(editingEntry.snapshot.titles, titleLanguage) : ''}
        onClose={() => setEditingEntry(null)}
        onSave={handleSaveEdit}
        onRemove={handleRemove}
      />

      <CollectionFormModal
        modalState={collectionModal}
        collections={collectionsMap}
        onClose={() => setCollectionModal(null)}
        onCreate={async (input) => {
          const created = await createCollection(input);
          setSelectedCollectionId(created.id);
          setToast({
            id: `col-create-${created.id}-${Date.now()}`,
            message: `Colección «${created.name}» creada`,
            variant: 'success',
          });
        }}
        onUpdate={async (id, patch) => {
          const updated = await updateCollection(id, patch);
          if (updated) {
            setToast({
              id: `col-edit-${updated.id}-${Date.now()}`,
              message: `Colección «${updated.name}» actualizada`,
              variant: 'success',
            });
          }
        }}
        onDelete={async (id) => {
          const deleted = await deleteCollection(id);
          if (selectedCollectionId === id) {
            setSelectedCollectionId(null);
          }
          if (deleted) {
            setToast({
              id: `col-del-${id}-${Date.now()}`,
              message: `Colección «${deleted.name}» eliminada`,
              variant: 'info',
            });
          }
        }}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </PageContainer>
  );
}
