import { Check, RotateCcw, Search } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';
import type { ExternalMangaSearchItem } from '@/types/externalSource';

export interface MangaMatchPickerProps {
  providerName: string;
  currentQuery: string;
  results: readonly ExternalMangaSearchItem[];
  activeSlug: string | null;
  hasOverride: boolean;
  isLoading: boolean;
  onSearchSubmit: (query: string) => void;
  onSelectItem: (item: ExternalMangaSearchItem) => void;
  onClearOverride: () => void;
}

export function MangaMatchPicker({
  providerName,
  currentQuery,
  results,
  activeSlug,
  hasOverride,
  isLoading,
  onSearchSubmit,
  onSelectItem,
  onClearOverride,
}: MangaMatchPickerProps) {
  const [inputValue, setInputValue] = useState(currentQuery);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = inputValue.trim();
    if (trimmed) {
      onSearchSubmit(trimmed);
    }
  };

  return (
    <section
      aria-label={`Vincular manga manualmente en ${providerName}`}
      className="space-y-3 rounded-2xl border border-line bg-elevated p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-ink">
          Buscar y vincular manualmente en {providerName}
        </p>
        {hasOverride ? (
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<RotateCcw className="size-3.5" aria-hidden="true" />}
            onClick={onClearOverride}
          >
            Restaurar automático
          </Button>
        ) : null}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          value={inputValue}
          onChange={(event) => setInputValue(event.target.value)}
          aria-label="Buscar título de manga en el proveedor"
          placeholder="Escribe el título del manga…"
          className="min-h-10 flex-1 rounded-xl border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
        />
        <Button
          type="submit"
          size="sm"
          variant="primary"
          leftIcon={<Search className="size-3.5" aria-hidden="true" />}
        >
          Buscar
        </Button>
      </form>

      {isLoading ? (
        <div aria-label="Buscando coincidencias de manga" className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : results.length === 0 ? (
        <p className="text-xs text-ink-muted">
          Sin resultados en {providerName} para «{currentQuery}».
        </p>
      ) : (
        <ul className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
          {results.map((item) => {
            const isSelected = item.slug === activeSlug;
            return (
              <li key={item.slug}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectItem(item)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-xs cursor-pointer transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    isSelected
                      ? 'border-jade/50 bg-jade-soft/50 text-ink'
                      : 'border-line bg-surface text-ink-secondary hover:border-accent/40 hover:text-ink',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.coverUrl ? (
                      <img
                        src={item.coverUrl}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="h-10 w-7 shrink-0 rounded object-cover bg-elevated"
                      />
                    ) : null}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{item.title}</p>
                      <p className="truncate text-[11px] text-ink-muted">
                        {item.type || 'Manga'} · {item.slug}
                      </p>
                    </div>
                  </div>
                  {isSelected ? (
                    <Check className="size-4 shrink-0 text-jade" aria-hidden="true" />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
