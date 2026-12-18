import { useQuery } from '@tanstack/react-query';
import { m } from 'framer-motion';
import { ArrowRight, BookmarkCheck, Compass, Search, X } from 'lucide-react';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router';
import { CategoryBadge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { useDebounce } from '@/hooks/useDebounce';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { cn } from '@/lib/cn';
import { filterFamilyFriendlyItems, getFamilyFriendlyGenreNotIn } from '@/lib/contentFilter';
import {
  formatCountLabel,
  formatMediaFormat,
  formatReleaseStatus,
  formatTrackStatus,
  getMediaDetailPath,
  getPreferredTitle,
} from '@/lib/media';
import { MOTION_DURATION, easeOutCurve } from '@/lib/motion';
import { STALE_TIMES, mediaQueryKeys } from '@/lib/queryClient';
import { searchMedia } from '@/services/mediaService';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { LibraryEntry, TitleLanguage } from '@/types/library';
import type { MediaSummary } from '@/types/media';

export interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface PaletteItem {
  id: string;
  to: string;
}

const MAX_LIBRARY_DEFAULT = 5;
const MAX_LIBRARY_MATCHES = 6;
const MAX_ANILIST_RESULTS = 6;

function matchesNormalizedQuery(titles: MediaSummary['titles'], normalizedQuery: string): boolean {
  const candidates = [titles.romaji, titles.english, titles.native];
  return candidates.some((title) =>
    Boolean(title && title.toLowerCase().includes(normalizedQuery)),
  );
}

function formatEntryProgress(entry: LibraryEntry): string {
  const total =
    entry.category === 'MANGA' ? entry.snapshot.totalChapters : entry.snapshot.totalEpisodes;
  const unit = entry.category === 'MANGA' ? 'Cap.' : 'Ep.';
  return total !== null ? `${unit} ${entry.progress}/${total}` : `${unit} ${entry.progress}`;
}

function sortLibraryEntries(
  entries: LibraryEntry[],
  normalizedQuery: string,
  titleLanguage: TitleLanguage,
): LibraryEntry[] {
  return [...entries].sort((a, b) => {
    if (normalizedQuery) {
      const titleA = getPreferredTitle(a.snapshot.titles, titleLanguage).toLowerCase();
      const titleB = getPreferredTitle(b.snapshot.titles, titleLanguage).toLowerCase();
      const prefixA = titleA.startsWith(normalizedQuery) ? 1 : 0;
      const prefixB = titleB.startsWith(normalizedQuery) ? 1 : 0;
      if (prefixA !== prefixB) {
        return prefixB - prefixA;
      }
    }
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
}

export default function CommandPaletteModal({ isOpen, onClose }: CommandPaletteModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();
  const debouncedQuery = useDebounce(trimmedQuery, 400);

  const entries = useLibraryStore((state) => state.entries);
  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);
  const familyFriendly = usePreferencesStore((state) => state.familyFriendly);
  const genreNotIn = getFamilyFriendlyGenreNotIn(familyFriendly);

  useFocusTrap(dialogRef, isOpen);

  const activeLibraryEntries = useMemo(
    () => Object.values(entries).filter((entry) => entry.deletedAt === null),
    [entries],
  );

  const libraryMatches = useMemo(() => {
    const filtered = normalizedQuery
      ? activeLibraryEntries.filter((entry) =>
          matchesNormalizedQuery(entry.snapshot.titles, normalizedQuery),
        )
      : activeLibraryEntries;

    const sorted = sortLibraryEntries(filtered, normalizedQuery, titleLanguage);
    return sorted.slice(0, normalizedQuery ? MAX_LIBRARY_MATCHES : MAX_LIBRARY_DEFAULT);
  }, [activeLibraryEntries, normalizedQuery, titleLanguage]);

  const activeLibraryIds = useMemo(() => {
    const keys = new Set<string>();
    const anilistIds = new Set<number>();
    for (const entry of activeLibraryEntries) {
      keys.add(entry.id);
      anilistIds.add(entry.anilistId);
    }
    return { keys, anilistIds };
  }, [activeLibraryEntries]);

  const canSearchAniList = isOpen && debouncedQuery.length >= 2;
  const anilistQuery = useQuery({
    queryKey: mediaQueryKeys.search({
      search: debouncedQuery,
      genreNotIn,
      page: 1,
      perPage: MAX_ANILIST_RESULTS,
    }),
    enabled: canSearchAniList,
    staleTime: STALE_TIMES.SEARCH,
    queryFn: ({ signal }) =>
      searchMedia(
        {
          search: debouncedQuery,
          genreNotIn,
          page: 1,
          perPage: MAX_ANILIST_RESULTS,
        },
        signal,
      ),
  });

  const anilistMatches = useMemo(() => {
    const items = filterFamilyFriendlyItems(anilistQuery.data?.items ?? [], familyFriendly);
    return items.filter(
      (item) =>
        !activeLibraryIds.keys.has(item.key) && !activeLibraryIds.anilistIds.has(item.anilistId),
    );
  }, [anilistQuery.data?.items, activeLibraryIds, familyFriendly]);

  const discoverPath = trimmedQuery
    ? `/descubrir?q=${encodeURIComponent(trimmedQuery)}`
    : '/descubrir';

  const selectableItems = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [];
    for (const entry of libraryMatches) {
      list.push({
        id: `library:${entry.id}`,
        to: getMediaDetailPath(entry.category, entry.anilistId),
      });
    }
    for (const item of anilistMatches) {
      list.push({
        id: `anilist:${item.key}`,
        to: getMediaDetailPath(item.category, item.anilistId),
      });
    }
    list.push({
      id: 'discover:all',
      to: discoverPath,
    });
    return list;
  }, [libraryMatches, anilistMatches, discoverPath]);

  const selectionScope = `${query}::${selectableItems.map((item) => item.id).join('|')}`;
  const [selectionState, setSelectionState] = useState<{ scope: string; index: number }>({
    scope: selectionScope,
    index: 0,
  });

  const activeIndex =
    selectionState.scope === selectionScope && selectableItems.length > 0
      ? Math.min(selectionState.index, selectableItems.length - 1)
      : 0;
  const activeItemId = selectableItems[activeIndex]?.id ?? null;

  const navigateAndClose = useCallback(
    (to: string) => {
      onClose();
      void navigate(to);
    },
    [navigate, onClose],
  );

  const registerItemRef = useCallback((id: string, element: HTMLButtonElement | null) => {
    if (element) {
      itemRefs.current.set(id, element);
    } else {
      itemRefs.current.delete(id);
    }
  }, []);

  const moveSelection = useCallback(
    (delta: number) => {
      if (selectableItems.length === 0) {
        return;
      }
      const nextIndex = (activeIndex + delta + selectableItems.length) % selectableItems.length;
      setSelectionState({ scope: selectionScope, index: nextIndex });
      const targetItem = selectableItems[nextIndex];
      if (targetItem) {
        itemRefs.current.get(targetItem.id)?.scrollIntoView?.({ block: 'nearest' });
      }
    },
    [activeIndex, selectableItems, selectionScope],
  );

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveSelection(1);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveSelection(-1);
      return;
    }

    if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
      const selected = selectableItems[activeIndex];
      if (selected) {
        event.preventDefault();
        navigateAndClose(selected.to);
      }
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: MOTION_DURATION.fast, ease: easeOutCurve }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-overlay/80 px-4 pt-16 pb-6 backdrop-blur-md sm:pt-24"
    >
      <m.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="command-palette-title"
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.98, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: -8 }}
        transition={{ duration: MOTION_DURATION.fast, ease: easeOutCurve }}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-line-strong bg-surface shadow-elevated"
      >
        <h2 id="command-palette-title" className="sr-only">
          Buscador rápido global
        </h2>

        <div className="flex items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
          <Search className="size-4.5 shrink-0 text-accent" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Buscar en tu biblioteca o en AniList"
            placeholder="Buscar anime, donghua o manga..."
            className="min-h-10 flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          <button
            type="button"
            aria-label="Cerrar buscador rápido"
            onClick={onClose}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-elevated text-ink-secondary hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div
          role="listbox"
          aria-label="Resultados de búsqueda rápida"
          className="flex-1 space-y-4 overflow-y-auto p-3 sm:p-4"
        >
          <section aria-label="Tu biblioteca" className="space-y-1.5">
            <div className="flex items-center justify-between px-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-jade">
                <BookmarkCheck className="size-3.5" aria-hidden="true" />
                Tu biblioteca
              </span>
              <span className="text-[11px] text-ink-muted">Instantáneo</span>
            </div>

            {libraryMatches.length > 0 ? (
              <div className="space-y-1">
                {libraryMatches.map((entry) => {
                  const id = `library:${entry.id}`;
                  const isActive = activeItemId === id;
                  const title = getPreferredTitle(entry.snapshot.titles, titleLanguage);
                  const detailPath = getMediaDetailPath(entry.category, entry.anilistId);

                  return (
                    <button
                      key={id}
                      ref={(el) => registerItemRef(id, el)}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => {
                        const idx = selectableItems.findIndex((item) => item.id === id);
                        if (idx >= 0) {
                          setSelectionState({ scope: selectionScope, index: idx });
                        }
                      }}
                      onClick={() => navigateAndClose(detailPath)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                        isActive
                          ? 'border-accent/60 bg-accent-soft/60 text-ink'
                          : 'border-transparent hover:bg-elevated/80 text-ink',
                      )}
                    >
                      <img
                        src={entry.snapshot.coverImage.large}
                        alt={title}
                        className="h-12 w-8.5 shrink-0 rounded-lg object-cover bg-elevated"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                          <CategoryBadge category={entry.category} />
                          <span>{formatTrackStatus(entry.status, entry.category)}</span>
                          <span className="text-jade font-medium tabular-nums">
                            {formatEntryProgress(entry)}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl px-3 py-2 text-xs text-ink-muted">
                {normalizedQuery
                  ? 'Sin coincidencias en tu biblioteca local.'
                  : 'Aún no tienes obras guardadas en tu biblioteca.'}
              </p>
            )}
          </section>

          <section aria-label="Catálogo AniList" className="space-y-1.5 border-t border-line pt-3">
            <div className="flex items-center justify-between px-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent">
                <Compass className="size-3.5" aria-hidden="true" />
                Catálogo AniList
              </span>
              {trimmedQuery.length > 0 && trimmedQuery.length < 2 ? (
                <span className="text-[11px] text-ink-muted">Escribe al menos 2 caracteres</span>
              ) : null}
            </div>

            {trimmedQuery.length < 2 ? (
              <p className="rounded-xl px-3 py-2 text-xs text-ink-muted">
                Escribe 2 o más caracteres para buscar obras en AniList.
              </p>
            ) : anilistQuery.isLoading ||
              (trimmedQuery !== debouncedQuery && anilistMatches.length === 0) ? (
              <div aria-label="Buscando en AniList" className="space-y-2 px-2 py-1">
                <Skeleton className="h-14 w-full" rounded="xl" />
                <Skeleton className="h-14 w-full" rounded="xl" />
              </div>
            ) : anilistQuery.isError ? (
              <p className="rounded-xl px-3 py-2 text-xs text-danger">
                No pudimos consultar AniList en este momento. Puedes abrir la búsqueda completa.
              </p>
            ) : anilistMatches.length > 0 ? (
              <div className="space-y-1">
                {anilistMatches.map((item) => {
                  const id = `anilist:${item.key}`;
                  const isActive = activeItemId === id;
                  const title = getPreferredTitle(item.titles, titleLanguage);
                  const detailPath = getMediaDetailPath(item.category, item.anilistId);

                  return (
                    <button
                      key={id}
                      ref={(el) => registerItemRef(id, el)}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => {
                        const idx = selectableItems.findIndex((entry) => entry.id === id);
                        if (idx >= 0) {
                          setSelectionState({ scope: selectionScope, index: idx });
                        }
                      }}
                      onClick={() => navigateAndClose(detailPath)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                        isActive
                          ? 'border-accent/60 bg-accent-soft/60 text-ink'
                          : 'border-transparent hover:bg-elevated/80 text-ink',
                      )}
                    >
                      <img
                        src={item.coverImage.large}
                        alt={title}
                        className="h-12 w-8.5 shrink-0 rounded-lg object-cover bg-elevated"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                          <CategoryBadge category={item.category} />
                          <span>{formatMediaFormat(item.format)}</span>
                          <span>{formatReleaseStatus(item.releaseStatus)}</span>
                          <span className="text-ink-muted">{formatCountLabel(item)}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl px-3 py-2 text-xs text-ink-muted">
                No encontramos nuevos resultados en AniList para «{debouncedQuery}».
              </p>
            )}
          </section>

          <div className="border-t border-line pt-3">
            <button
              ref={(el) => registerItemRef('discover:all', el)}
              type="button"
              role="option"
              aria-selected={activeItemId === 'discover:all'}
              onMouseEnter={() => {
                const idx = selectableItems.findIndex((item) => item.id === 'discover:all');
                if (idx >= 0) {
                  setSelectionState({ scope: selectionScope, index: idx });
                }
              }}
              onClick={() => navigateAndClose(discoverPath)}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left text-sm font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                activeItemId === 'discover:all'
                  ? 'border-accent/60 bg-accent-soft text-accent'
                  : 'border-line bg-elevated/60 text-ink-secondary hover:text-ink',
              )}
            >
              <span className="truncate">
                {trimmedQuery
                  ? `Abrir búsqueda completa «${trimmedQuery}» en Descubrir`
                  : 'Abrir búsqueda completa en Descubrir'}
              </span>
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>

        <footer className="hidden items-center justify-between border-t border-line bg-elevated/45 px-4 py-2 text-[11px] text-ink-muted sm:flex">
          <span>↑↓ navegar · Enter abrir · Esc cerrar</span>
          <span>Ctrl+K / Cmd+K</span>
        </footer>
      </m.div>
    </m.div>
  );
}
