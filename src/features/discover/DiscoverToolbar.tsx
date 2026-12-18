import { Building2, Columns2, LayoutGrid, ListOrdered, RotateCcw, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { DISCOVER_GENRES, DISCOVER_SORT_OPTIONS, DISCOVER_STATUS_OPTIONS } from '@/lib/media';
import type { MediaReleaseStatus, MediaSort } from '@/types/media';
import type {
  DiscoverCategoryFilter,
  DiscoverUrlState,
  DiscoverViewMode,
} from './discoverSearchParams';

const DISCOVER_TABS: readonly TabItem<DiscoverCategoryFilter>[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'ANIME', label: 'Anime' },
  { value: 'DONGHUA', label: 'Donghua' },
  { value: 'MANGA', label: 'Manga' },
];

export interface DiscoverToolbarProps {
  urlState: DiscoverUrlState;
  searchInput: string;
  resolvedStudioName?: string | null;
  hasActiveFilters: boolean;
  onSearchInputChange: (value: string) => void;
  onCategoryChange: (category: DiscoverCategoryFilter) => void;
  onGenreChange: (genre: string) => void;
  onStatusChange: (status: MediaReleaseStatus | '') => void;
  onSortChange: (sort: MediaSort) => void;
  onViewChange: (view: DiscoverViewMode) => void;
  onClearStudio: () => void;
  onClearFilters: () => void;
}

const SELECT_CLASSES =
  'min-h-11 rounded-xl border border-line bg-surface px-3 text-sm text-ink transition-colors hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30';

export function DiscoverToolbar({
  urlState,
  searchInput,
  resolvedStudioName,
  hasActiveFilters,
  onSearchInputChange,
  onCategoryChange,
  onGenreChange,
  onStatusChange,
  onSortChange,
  onViewChange,
  onClearStudio,
  onClearFilters,
}: DiscoverToolbarProps) {
  const studioLabel = resolvedStudioName || urlState.studioName || `#${urlState.studioId}`;
  return (
    <section aria-label="Filtros y búsqueda de catálogo" className="space-y-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          items={DISCOVER_TABS}
          value={urlState.category}
          onChange={onCategoryChange}
          layoutId="discover-category-tabs"
          ariaLabel="Categorías para descubrir"
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => onSearchInputChange(event.target.value)}
              aria-label="Buscar anime, donghua o manga"
              placeholder="Buscar anime, donghua o manga…"
              className="min-h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-10 text-sm text-ink placeholder:text-ink-muted transition-colors hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => onSearchInputChange('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div
            className="flex items-center gap-1.5"
            role="group"
            aria-label="Modo de visualización"
          >
            <Button
              size="sm"
              variant={urlState.view === 'posters' ? 'primary' : 'secondary'}
              aria-pressed={urlState.view === 'posters'}
              leftIcon={<LayoutGrid className="size-3.5" aria-hidden="true" />}
              onClick={() => onViewChange('posters')}
            >
              Pósters
            </Button>
            <Button
              size="sm"
              variant={urlState.view === 'split' ? 'primary' : 'secondary'}
              aria-pressed={urlState.view === 'split'}
              leftIcon={<Columns2 className="size-3.5" aria-hidden="true" />}
              onClick={() => onViewChange('split')}
            >
              Temporada
            </Button>
            <Button
              size="sm"
              variant={urlState.view === 'ranking' ? 'primary' : 'secondary'}
              aria-pressed={urlState.view === 'ranking'}
              leftIcon={<ListOrdered className="size-3.5" aria-hidden="true" />}
              onClick={() => onViewChange('ranking')}
            >
              Ranking
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-secondary sm:flex-row sm:items-center sm:gap-2">
          <span>Género</span>
          <select
            aria-label="Filtrar por género"
            value={urlState.genre}
            onChange={(event) => onGenreChange(event.target.value)}
            className={SELECT_CLASSES}
          >
            <option value="">Todos los géneros</option>
            {DISCOVER_GENRES.map((genre) => (
              <option key={genre.value} value={genre.value}>
                {genre.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium text-ink-secondary sm:flex-row sm:items-center sm:gap-2">
          <span>Estado</span>
          <select
            aria-label="Filtrar por estado de emisión"
            value={urlState.status}
            onChange={(event) => onStatusChange(event.target.value as MediaReleaseStatus | '')}
            className={SELECT_CLASSES}
          >
            <option value="">Cualquier estado</option>
            {DISCOVER_STATUS_OPTIONS.map((statusOption) => (
              <option key={statusOption.value} value={statusOption.value}>
                {statusOption.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium text-ink-secondary sm:flex-row sm:items-center sm:gap-2">
          <span>Ordenar</span>
          <select
            aria-label="Ordenar resultados"
            value={urlState.sort}
            onChange={(event) => onSortChange(event.target.value as MediaSort)}
            className={SELECT_CLASSES}
          >
            {DISCOVER_SORT_OPTIONS.map((sortOption) => (
              <option key={sortOption.value} value={sortOption.value}>
                {sortOption.label}
              </option>
            ))}
          </select>
        </label>

        {urlState.studioId !== null ? (
          <div className="inline-flex min-h-10 items-center gap-2 rounded-full border border-accent/45 bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
            <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Estudio: {studioLabel}</span>
            <button
              type="button"
              onClick={onClearStudio}
              aria-label="Quitar filtro de estudio"
              className="inline-flex size-6 items-center justify-center rounded-full text-accent hover:bg-surface/70 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {hasActiveFilters ? (
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<RotateCcw className="size-3.5" aria-hidden="true" />}
            onClick={onClearFilters}
          >
            Limpiar filtros
          </Button>
        ) : null}
      </div>
    </section>
  );
}
