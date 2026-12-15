import { BookmarkCheck, LayoutGrid, List, SearchX } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { MediaListRow } from '@/components/media/MediaListRow';
import { PosterCard } from '@/components/media/PosterCard';
import { CategoryBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListRowSkeleton, MediaCardSkeleton } from '@/components/ui/Skeleton';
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

export default function LibraryPage() {
  const navigate = useNavigate();
  const [category, setCategory] = useState<LibraryCategoryTab>('ALL');
  const [status, setStatus] = useState<LibraryStatusFilter>('ALL');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<LibrarySortOption>('RECENT');
  const [editingEntry, setEditingEntry] = useState<LibraryEntry | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const entriesMap = useLibraryStore((state) => state.entries);
  const isHydrated = useLibraryStore((state) => state.isHydrated);
  const isLoading = useLibraryStore((state) => state.isLoading);
  const incrementProgress = useLibraryStore((state) => state.incrementProgress);
  const restoreEntry = useLibraryStore((state) => state.restoreEntry);
  const upsertMediaEntry = useLibraryStore((state) => state.upsertMediaEntry);
  const toggleFavorite = useLibraryStore((state) => state.toggleFavorite);
  const removeEntry = useLibraryStore((state) => state.removeEntry);

  const defaultLibraryView = usePreferencesStore((state) => state.defaultLibraryView);
  const setDefaultLibraryView = usePreferencesStore((state) => state.setDefaultLibraryView);
  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);

  const allEntries = useMemo(() => Object.values(entriesMap), [entriesMap]);
  const categoryCounts = useMemo(() => countEntriesByCategory(allEntries), [allEntries]);

  const visibleEntries = useMemo(
    () =>
      filterAndSortLibraryEntries(allEntries, {
        category,
        status,
        query,
        sort,
        titleLanguage,
      }),
    [allEntries, category, status, query, sort, titleLanguage],
  );

  const hasActiveFilters =
    category !== 'ALL' || status !== 'ALL' || query.trim().length > 0 || sort !== 'RECENT';

  const handleClearFilters = useCallback(() => {
    setCategory('ALL');
    setStatus('ALL');
    setQuery('');
    setSort('RECENT');
  }, []);

  const handleIncrement = useCallback(
    async (entry: LibraryEntry, title: string) => {
      const result = await incrementProgress(entry.id);
      if (!result) {
        return;
      }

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
      if (!removed) {
        return;
      }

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

  const showInitialSkeleton = !isHydrated && isLoading;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Mi Biblioteca"
        subtitle="Organiza tus Anime, Donghua y Manga con progreso instantáneo y respaldo local."
        badge={category !== 'ALL' ? <CategoryBadge category={category} /> : undefined}
        actions={
          <div className="flex items-center gap-1.5" role="group" aria-label="Vista de biblioteca">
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
        }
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
          description="Ningún título coincide con los filtros o búsqueda actual."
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
                imageUrl={entry.snapshot.coverImage.extraLarge || entry.snapshot.coverImage.large}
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
                imageUrl={entry.snapshot.coverImage.large || entry.snapshot.coverImage.extraLarge}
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

      <LibraryEditModal
        entry={editingEntry}
        title={editingEntry ? getPreferredTitle(editingEntry.snapshot.titles, titleLanguage) : ''}
        onClose={() => setEditingEntry(null)}
        onSave={handleSaveEdit}
        onRemove={handleRemove}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </PageContainer>
  );
}
