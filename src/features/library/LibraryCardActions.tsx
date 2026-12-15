import { Heart, Pencil, Plus } from 'lucide-react';
import type { MouseEvent } from 'react';
import { cn } from '@/lib/cn';
import { formatTrackStatus } from '@/lib/media';
import { getMediaTotalCount } from '@/stores/useLibraryStore';
import type { LibraryEntry } from '@/types/library';
import { formatEntryProgressChip } from './libraryFilters';

export interface LibraryCardActionsProps {
  entry: LibraryEntry;
  title: string;
  compact?: boolean;
  onIncrement: (entry: LibraryEntry, title: string) => void;
  onToggleFavorite: (entry: LibraryEntry) => void;
  onEdit: (entry: LibraryEntry) => void;
}

export function LibraryCardActions({
  entry,
  title,
  compact = false,
  onIncrement,
  onToggleFavorite,
  onEdit,
}: LibraryCardActionsProps) {
  const total = getMediaTotalCount(entry);
  const isAtMax =
    total !== null && total > 0 && entry.progress >= total && entry.status === 'COMPLETED';
  const progressLabel = formatEntryProgressChip(entry);
  const statusLabel = formatTrackStatus(entry.status, entry.category);

  const stop = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div className={cn('flex items-center justify-between gap-1.5', !compact && 'gap-2')}>
      <div className="min-w-0">
        <span className="inline-flex items-center rounded-lg bg-elevated px-2 py-1 text-[11px] font-semibold text-ink tabular-nums">
          {progressLabel}
        </span>
        {compact ? <span className="ml-1.5 text-[11px] text-ink-muted">{statusLabel}</span> : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          disabled={isAtMax}
          onClick={(event) => {
            stop(event);
            onIncrement(entry, title);
          }}
          aria-label={`Sumar +1 progreso a ${title}`}
          title={isAtMax ? 'Progreso completo' : 'Sumar +1'}
          className="inline-flex min-h-9 min-w-9 items-center justify-center gap-0.5 rounded-xl border border-jade/35 bg-jade-soft px-2 text-xs font-semibold text-jade hover:bg-jade hover:text-on-jade cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          <span>1</span>
        </button>

        <button
          type="button"
          aria-pressed={entry.isFavorite}
          aria-label={
            entry.isFavorite ? `Quitar ${title} de favoritos` : `Marcar ${title} como favorito`
          }
          onClick={(event) => {
            stop(event);
            onToggleFavorite(entry);
          }}
          className={cn(
            'inline-flex size-9 items-center justify-center rounded-xl border cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            entry.isFavorite
              ? 'border-gold/45 bg-gold-soft text-gold'
              : 'border-line bg-elevated text-ink-muted hover:border-line-strong hover:text-ink',
          )}
        >
          <Heart className={cn('size-4', entry.isFavorite && 'fill-current')} aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label={`Editar ${title}`}
          onClick={(event) => {
            stop(event);
            onEdit(entry);
          }}
          className="inline-flex size-9 items-center justify-center rounded-xl border border-line bg-elevated text-ink-secondary hover:border-accent/50 hover:text-accent cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
