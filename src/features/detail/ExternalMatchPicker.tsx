import { Check, RotateCcw, Search } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import type { ExternalSearchItem } from '@/types/externalSource';

export interface ExternalMatchPickerProps {
  currentQuery: string;
  results: ExternalSearchItem[];
  activeSlug: string | null;
  hasOverride: boolean;
  isLoading: boolean;
  onSearchSubmit: (nextQuery: string) => void;
  onSelectSlug: (slug: string) => void;
  onClearOverride: () => void;
}

export function ExternalMatchPicker({
  currentQuery,
  results,
  activeSlug,
  hasOverride,
  isLoading,
  onSearchSubmit,
  onSelectSlug,
  onClearOverride,
}: ExternalMatchPickerProps) {
  const [draftQuery, setDraftQuery] = useState(currentQuery);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = draftQuery.trim();
    if (!trimmed) {
      return;
    }
    onSearchSubmit(trimmed);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-elevated/75 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Cambiar serie vinculada
        </p>
        {hasOverride ? (
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<RotateCcw className="size-3.5" aria-hidden="true" />}
            onClick={onClearOverride}
          >
            Usar automático
          </Button>
        ) : null}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          aria-label="Buscar serie en el proveedor externo"
          value={draftQuery}
          onChange={(event) => setDraftQuery(event.target.value)}
          placeholder="Escribe el título para buscar..."
          className="min-h-10 flex-1 rounded-xl border border-line bg-surface px-3 text-xs text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <Button
          type="submit"
          size="sm"
          variant="secondary"
          isLoading={isLoading}
          leftIcon={<Search className="size-3.5" aria-hidden="true" />}
        >
          Buscar
        </Button>
      </form>

      {results.length === 0 ? (
        <p className="text-xs text-ink-secondary">
          No encontramos coincidencias para esa búsqueda. Prueba con otro título o idioma.
        </p>
      ) : (
        <div className="grid max-h-48 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {results.map((item) => {
            const isSelected = item.slug === activeSlug;
            return (
              <button
                key={item.slug}
                type="button"
                onClick={() => onSelectSlug(item.slug)}
                className={cn(
                  'flex items-center gap-3 rounded-xl border p-2.5 text-left cursor-pointer transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  isSelected
                    ? 'border-accent bg-accent-soft/50'
                    : 'border-line bg-surface hover:border-line-strong',
                )}
              >
                {item.coverUrl ? (
                  <img
                    src={item.coverUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-12 w-9 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="h-12 w-9 shrink-0 rounded-lg bg-elevated" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 text-xs font-semibold text-ink">{item.title}</p>
                  <div className="mt-1 flex items-center gap-1.5">
                    {item.type ? <Badge>{item.type}</Badge> : null}
                    <span className="truncate text-[11px] text-ink-muted">{item.slug}</span>
                  </div>
                </div>
                {isSelected ? (
                  <Check className="size-4 shrink-0 text-accent" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
