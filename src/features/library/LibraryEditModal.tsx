import { AnimatePresence, m } from 'framer-motion';
import { Heart, Trash2, X } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { cn } from '@/lib/cn';
import { formatTrackStatus } from '@/lib/media';
import { MOTION_DURATION, easeOutCurve } from '@/lib/motion';
import { getMediaTotalCount, type UpsertMediaEntryInput } from '@/stores/useLibraryStore';
import type { LibraryEntry, TrackStatus } from '@/types/library';
import { CollectionPicker } from './CollectionPicker';

const EDITABLE_STATUSES: readonly TrackStatus[] = [
  'ACTIVE',
  'PLANNED',
  'COMPLETED',
  'PAUSED',
  'DROPPED',
];

const SCORE_OPTIONS: readonly number[] = [
  10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6, 5.5, 5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1,
];

export interface LibraryEditModalProps {
  entry: LibraryEntry | null;
  title: string;
  onClose: () => void;
  onSave: (input: UpsertMediaEntryInput) => Promise<void>;
  onRemove: (entry: LibraryEntry) => Promise<void>;
}

interface LibraryEditDialogProps {
  entry: LibraryEntry;
  title: string;
  onClose: () => void;
  onSave: (input: UpsertMediaEntryInput) => Promise<void>;
  onRemove: (entry: LibraryEntry) => Promise<void>;
}

function LibraryEditDialog({ entry, title, onClose, onSave, onRemove }: LibraryEditDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<TrackStatus>(entry.status);
  const [progress, setProgress] = useState(entry.progress);
  const [score, setScore] = useState<number | null>(entry.score);
  const [isFavorite, setIsFavorite] = useState(entry.isFavorite);
  const [notes, setNotes] = useState(entry.notes);
  const [isSaving, setIsSaving] = useState(false);

  useFocusTrap(dialogRef, true);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const total = getMediaTotalCount(entry);
  const hasKnownTotal = total !== null && total > 0;
  const unitLabel = entry.category === 'MANGA' ? 'capítulos' : 'episodios';

  const handleStatusChange = (nextStatus: TrackStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'COMPLETED' && hasKnownTotal) {
      setProgress(total);
    }
  };

  const handleProgressChange = (rawValue: string) => {
    const parsed = Number.parseInt(rawValue, 10);
    const safe = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    setProgress(hasKnownTotal ? Math.min(safe, total) : safe);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    const clamped = hasKnownTotal ? Math.min(Math.max(0, progress), total) : Math.max(0, progress);
    const finalProgress = status === 'COMPLETED' && hasKnownTotal ? total : clamped;
    const completedAt =
      status === 'COMPLETED' ? (entry.completedAt ?? new Date().toISOString()) : null;

    setIsSaving(true);
    try {
      await onSave({
        media: entry.snapshot,
        status,
        progress: finalProgress,
        score,
        isFavorite,
        notes,
        completedAt,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: MOTION_DURATION.fast, ease: easeOutCurve }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <m.div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="library-edit-modal-title"
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: MOTION_DURATION.fast, ease: easeOutCurve }}
        className="w-full max-w-lg rounded-2xl border border-line-strong bg-surface p-5 shadow-elevated focus:outline-none sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Editar seguimiento
            </p>
            <h2 id="library-edit-modal-title" className="truncate text-lg font-bold text-ink">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar editor"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-elevated hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-medium text-ink-secondary">
              <span>Estado</span>
              <select
                aria-label="Estado de seguimiento"
                value={status}
                onChange={(event) => handleStatusChange(event.target.value as TrackStatus)}
                className="min-h-11 w-full rounded-xl border border-line bg-elevated px-3 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
              >
                {EDITABLE_STATUSES.map((option) => (
                  <option key={option} value={option}>
                    {formatTrackStatus(option, entry.category)}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-ink-secondary">
              <span>
                Progreso ({unitLabel}
                {hasKnownTotal ? ` / ${total}` : ''})
              </span>
              <input
                type="number"
                min={0}
                max={hasKnownTotal ? total : undefined}
                aria-label="Progreso actual"
                value={progress}
                onChange={(event) => handleProgressChange(event.target.value)}
                className="min-h-11 w-full rounded-xl border border-line bg-elevated px-3 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-medium text-ink-secondary">
              <span>Puntuación personal</span>
              <select
                aria-label="Puntuación personal"
                value={score ?? ''}
                onChange={(event) =>
                  setScore(event.target.value ? Number(event.target.value) : null)
                }
                className="min-h-11 w-full rounded-xl border border-line bg-elevated px-3 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
              >
                <option value="">Sin puntuación</option>
                {SCORE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {value} / 10
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col justify-end">
              <button
                type="button"
                aria-pressed={isFavorite}
                onClick={() => setIsFavorite((prev) => !prev)}
                className={cn(
                  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  isFavorite
                    ? 'border-gold/45 bg-gold-soft text-gold'
                    : 'border-line bg-elevated text-ink-secondary hover:border-line-strong hover:text-ink',
                )}
              >
                <Heart className={cn('size-4', isFavorite && 'fill-current')} aria-hidden="true" />
                <span>{isFavorite ? 'En favoritos' : 'Marcar favorito'}</span>
              </button>
            </div>
          </div>

          <label className="block space-y-1.5 text-xs font-medium text-ink-secondary">
            <span>Notas personales</span>
            <textarea
              rows={3}
              aria-label="Notas personales"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Añade notas, plataforma o impresiones..."
              className="w-full rounded-xl border border-line bg-elevated p-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </label>

          <CollectionPicker mediaKey={entry.id} />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-danger hover:bg-danger-soft hover:text-danger"
              leftIcon={<Trash2 className="size-4" aria-hidden="true" />}
              onClick={() => {
                void onRemove(entry).then(onClose);
              }}
            >
              Quitar de biblioteca
            </Button>

            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={isSaving}>
                Guardar cambios
              </Button>
            </div>
          </div>
        </form>
      </m.div>
    </m.div>
  );
}

export function LibraryEditModal({
  entry,
  title,
  onClose,
  onSave,
  onRemove,
}: LibraryEditModalProps) {
  return (
    <AnimatePresence>
      {entry ? (
        <LibraryEditDialog
          key={`${entry.id}:${entry.updatedAt}`}
          entry={entry}
          title={title}
          onClose={onClose}
          onSave={onSave}
          onRemove={onRemove}
        />
      ) : null}
    </AnimatePresence>
  );
}
