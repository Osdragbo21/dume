import { RotateCcw, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { cn } from '@/lib/cn';
import {
  LIBRARY_SORT_OPTIONS,
  LIBRARY_STATUS_OPTIONS,
  type LibraryCategoryTab,
  type LibrarySortOption,
  type LibraryStatusFilter,
} from './libraryFilters';

export interface LibraryToolbarProps {
  category: LibraryCategoryTab;
  categoryCounts: Record<LibraryCategoryTab, number>;
  status: LibraryStatusFilter;
  query: string;
  sort: LibrarySortOption;
  hasActiveFilters: boolean;
  onCategoryChange: (category: LibraryCategoryTab) => void;
  onStatusChange: (status: LibraryStatusFilter) => void;
  onQueryChange: (query: string) => void;
  onSortChange: (sort: LibrarySortOption) => void;
  onClearFilters: () => void;
}

export function LibraryToolbar({
  category,
  categoryCounts,
  status,
  query,
  sort,
  hasActiveFilters,
  onCategoryChange,
  onStatusChange,
  onQueryChange,
  onSortChange,
  onClearFilters,
}: LibraryToolbarProps) {
  const categoryTabs: readonly TabItem<LibraryCategoryTab>[] = [
    { value: 'ALL', label: 'Todos', badge: categoryCounts.ALL },
    { value: 'ANIME', label: 'Anime', badge: categoryCounts.ANIME },
    { value: 'DONGHUA', label: 'Donghua', badge: categoryCounts.DONGHUA },
    { value: 'MANGA', label: 'Manga', badge: categoryCounts.MANGA },
  ];

  return (
    <section aria-label="Filtros de Mi Biblioteca" className="space-y-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          items={categoryTabs}
          value={category}
          onChange={onCategoryChange}
          layoutId="library-category-tabs"
          ariaLabel="Filtrar biblioteca por categoría"
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              aria-label="Buscar en mi biblioteca"
              placeholder="Buscar en tu biblioteca…"
              className="min-h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-10 text-sm text-ink placeholder:text-ink-muted transition-colors hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
            {query ? (
              <button
                type="button"
                onClick={() => onQueryChange('')}
                aria-label="Limpiar búsqueda local"
                className="absolute right-2 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-ink-secondary">
            <span>Orden</span>
            <select
              aria-label="Ordenar biblioteca"
              value={sort}
              onChange={(event) => onSortChange(event.target.value as LibrarySortOption)}
              className="min-h-11 rounded-xl border border-line bg-surface px-3 text-sm text-ink transition-colors hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
            >
              {LIBRARY_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filtrar por estado"
        >
          {LIBRARY_STATUS_OPTIONS.map((option) => {
            const selected = status === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                onClick={() => onStatusChange(option.value)}
                className={cn(
                  'min-h-9 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  selected
                    ? 'border-accent/50 bg-accent-soft text-accent'
                    : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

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
