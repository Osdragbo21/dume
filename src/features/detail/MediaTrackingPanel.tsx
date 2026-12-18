import { BookmarkPlus, Heart, Minus, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { CollectionPicker } from '@/features/library/CollectionPicker';
import { cn } from '@/lib/cn';
import { formatTrackStatus } from '@/lib/media';
import { getMediaTotalCount, type UpsertMediaEntryInput } from '@/stores/useLibraryStore';
import type { LibraryEntry, TrackStatus } from '@/types/library';
import type { MediaItem, StreamingLink } from '@/types/media';
import { toMediaSummary } from './detailHelpers';

const TRACK_STATUS_OPTIONS: readonly TrackStatus[] = [
  'ACTIVE',
  'PLANNED',
  'COMPLETED',
  'PAUSED',
  'DROPPED',
];

const SCORE_OPTIONS: readonly number[] = [
  10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6, 5.5, 5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1,
];

export interface MediaTrackingPanelProps {
  media: MediaItem;
  title: string;
  entry: LibraryEntry | undefined;
  streamingLinks: readonly StreamingLink[];
  onQuickAdd: (status: Extract<TrackStatus, 'ACTIVE' | 'PLANNED'>) => void;
  onIncrement: () => void;
  onUpdateEntry: (patch: Partial<UpsertMediaEntryInput>) => Promise<void>;
  onToggleFavorite: () => void;
  onRemove: () => void;
}

interface TrackingEntryFormProps {
  media: MediaItem;
  entry: LibraryEntry;
  streamingLinks: readonly StreamingLink[];
  onIncrement: () => void;
  onUpdateEntry: (patch: Partial<UpsertMediaEntryInput>) => Promise<void>;
  onToggleFavorite: () => void;
  onRemove: () => void;
}

function TrackingEntryForm({
  media,
  entry,
  streamingLinks,
  onIncrement,
  onUpdateEntry,
  onToggleFavorite,
  onRemove,
}: TrackingEntryFormProps) {
  const [platformDraft, setPlatformDraft] = useState(entry.preferredPlatform ?? '');
  const [notesDraft, setNotesDraft] = useState(entry.notes);
  const [progressDraft, setProgressDraft] = useState(String(entry.progress));
  const [volumesDraft, setVolumesDraft] = useState(
    entry.progressVolumes !== null ? String(entry.progressVolumes) : '',
  );

  const [prevEntryUpdatedAt, setPrevEntryUpdatedAt] = useState(entry.updatedAt);
  if (entry.updatedAt !== prevEntryUpdatedAt) {
    setPrevEntryUpdatedAt(entry.updatedAt);
    setProgressDraft(String(entry.progress));
    setVolumesDraft(entry.progressVolumes !== null ? String(entry.progressVolumes) : '');
    setPlatformDraft(entry.preferredPlatform ?? '');
    setNotesDraft(entry.notes);
  }

  const total = getMediaTotalCount(entry);
  const hasTotal = total !== null && total > 0;
  const isManga = media.category === 'MANGA';
  const unitLabel = isManga ? 'Capítulos' : 'Episodios';

  const commitProgress = (rawValue: string) => {
    const parsed = Number.parseInt(rawValue, 10);
    const safe = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    const clamped = hasTotal ? Math.min(safe, total) : safe;
    setProgressDraft(String(clamped));
    if (clamped !== entry.progress) {
      void onUpdateEntry({
        progress: clamped,
        status: hasTotal && clamped >= total ? 'COMPLETED' : entry.status,
        completedAt:
          hasTotal && clamped >= total
            ? (entry.completedAt ?? new Date().toISOString())
            : entry.completedAt,
      });
    }
  };

  const commitVolumes = (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      if (entry.progressVolumes !== null) {
        void onUpdateEntry({ progressVolumes: null });
      }
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    const safe = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    const maxVolumes = media.totalVolumes;
    const clamped = maxVolumes !== null && maxVolumes > 0 ? Math.min(safe, maxVolumes) : safe;
    setVolumesDraft(String(clamped));
    if (clamped !== entry.progressVolumes) {
      void onUpdateEntry({ progressVolumes: clamped });
    }
  };

  const commitPlatformBlur = () => {
    const normalized = platformDraft.trim() || null;
    if (normalized !== entry.preferredPlatform) {
      void onUpdateEntry({ preferredPlatform: normalized });
    }
  };

  const commitNotesBlur = () => {
    if (notesDraft !== entry.notes) {
      void onUpdateEntry({ notes: notesDraft });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <label className="flex-1 space-y-1 text-xs font-medium text-ink-secondary">
          <span>Estado</span>
          <select
            aria-label="Estado en biblioteca"
            value={entry.status}
            onChange={(event) => {
              const nextStatus = event.target.value as TrackStatus;
              const nextProgress = nextStatus === 'COMPLETED' && hasTotal ? total : entry.progress;
              setProgressDraft(String(nextProgress));
              void onUpdateEntry({
                status: nextStatus,
                progress: nextProgress,
                completedAt:
                  nextStatus === 'COMPLETED'
                    ? (entry.completedAt ?? new Date().toISOString())
                    : null,
              });
            }}
            className="min-h-11 w-full rounded-xl border border-line bg-elevated px-3 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
          >
            {TRACK_STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {formatTrackStatus(option, media.category)}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          aria-pressed={entry.isFavorite}
          aria-label={entry.isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
          onClick={onToggleFavorite}
          className={cn(
            'mt-5 inline-flex size-11 shrink-0 items-center justify-center rounded-xl border cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            entry.isFavorite
              ? 'border-gold/45 bg-gold-soft text-gold'
              : 'border-line bg-elevated text-ink-muted hover:text-ink',
          )}
        >
          <Heart className={cn('size-4', entry.isFavorite && 'fill-current')} aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
          <span>{unitLabel}</span>
          <span>{hasTotal ? `de ${total}` : 'Total por confirmar'}</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={entry.progress <= 0}
            aria-label="Restar 1 de progreso"
            onClick={() => commitProgress(String(Math.max(0, entry.progress - 1)))}
          >
            <Minus className="size-3.5" aria-hidden="true" />
          </Button>
          <input
            type="number"
            min={0}
            max={hasTotal ? total : undefined}
            aria-label="Progreso numérico"
            value={progressDraft}
            onChange={(event) => setProgressDraft(event.target.value)}
            onBlur={(event) => commitProgress(event.target.value)}
            className="min-h-10 w-full rounded-xl border border-line bg-elevated px-3 text-center text-sm font-semibold text-ink tabular-nums focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
          <Button
            size="sm"
            variant="primary"
            disabled={hasTotal && entry.progress >= total && entry.status === 'COMPLETED'}
            aria-label="Sumar +1 progreso"
            leftIcon={<Plus className="size-3.5" aria-hidden="true" />}
            onClick={onIncrement}
          >
            1
          </Button>
        </div>
      </div>

      {isManga ? (
        <label className="block space-y-1 text-xs font-medium text-ink-secondary">
          <span>
            Volúmenes leídos
            {media.totalVolumes !== null ? ` (de ${media.totalVolumes})` : ''}
          </span>
          <input
            type="number"
            min={0}
            max={media.totalVolumes ?? undefined}
            aria-label="Volúmenes leídos"
            value={volumesDraft}
            onChange={(event) => setVolumesDraft(event.target.value)}
            onBlur={(event) => commitVolumes(event.target.value)}
            placeholder="0"
            className="min-h-10 w-full rounded-xl border border-line bg-elevated px-3 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
        </label>
      ) : null}

      <label className="block space-y-1 text-xs font-medium text-ink-secondary">
        <span>Puntuación personal</span>
        <select
          aria-label="Puntuación personal"
          value={entry.score ?? ''}
          onChange={(event) =>
            void onUpdateEntry({
              score: event.target.value ? Number(event.target.value) : null,
            })
          }
          className="min-h-10 w-full rounded-xl border border-line bg-elevated px-3 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
        >
          <option value="">Sin puntuación</option>
          {SCORE_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {value} / 10
            </option>
          ))}
        </select>
      </label>

      <div className="space-y-1.5">
        <label className="block space-y-1 text-xs font-medium text-ink-secondary">
          <span>Plataforma preferida</span>
          <input
            type="text"
            aria-label="Plataforma preferida"
            value={platformDraft}
            onChange={(event) => setPlatformDraft(event.target.value)}
            onBlur={commitPlatformBlur}
            placeholder={isManga ? 'Ej. MANGA Plus' : 'Ej. Crunchyroll, Bilibili…'}
            className="min-h-10 w-full rounded-xl border border-line bg-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
        </label>

        {streamingLinks.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {streamingLinks.slice(0, 4).map((link) => {
              const isSelected = platformDraft === link.site;
              return (
                <button
                  key={link.site}
                  type="button"
                  onClick={() => {
                    setPlatformDraft(link.site);
                    void onUpdateEntry({ preferredPlatform: link.site });
                  }}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[11px] font-medium cursor-pointer transition-colors',
                    isSelected
                      ? 'border-accent/50 bg-accent-soft text-accent'
                      : 'border-line bg-elevated text-ink-secondary hover:text-ink',
                  )}
                >
                  {link.site}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <label className="block space-y-1 text-xs font-medium text-ink-secondary">
        <span>Notas personales</span>
        <textarea
          rows={3}
          aria-label="Notas personales"
          value={notesDraft}
          onChange={(event) => setNotesDraft(event.target.value)}
          onBlur={commitNotesBlur}
          placeholder="Escribe impresiones o recordatorios…"
          className="w-full rounded-xl border border-line bg-elevated p-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
        />
      </label>

      <CollectionPicker mediaKey={entry.id} />

      <Button
        variant="ghost"
        size="sm"
        className="w-full text-danger hover:bg-danger-soft hover:text-danger"
        leftIcon={<Trash2 className="size-4" aria-hidden="true" />}
        onClick={onRemove}
      >
        Quitar de mi biblioteca
      </Button>
    </div>
  );
}

export function MediaTrackingPanel({
  media,
  title,
  entry,
  streamingLinks,
  onQuickAdd,
  onIncrement,
  onUpdateEntry,
  onToggleFavorite,
  onRemove,
}: MediaTrackingPanelProps) {
  const activeLabel = media.category === 'MANGA' ? 'Leyendo' : 'Viendo';
  const summary = toMediaSummary(media);

  return (
    <aside
      aria-label={`Seguimiento de ${title}`}
      className="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-card lg:sticky lg:top-24"
    >
      <h2 className="text-base font-bold text-ink">Tu seguimiento</h2>

      {entry ? (
        <TrackingEntryForm
          key={entry.id}
          media={media}
          entry={entry}
          streamingLinks={streamingLinks}
          onIncrement={onIncrement}
          onUpdateEntry={(patch) => onUpdateEntry({ media: summary, ...patch })}
          onToggleFavorite={onToggleFavorite}
          onRemove={onRemove}
        />
      ) : (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-ink-secondary">
            Añade esta obra a tu biblioteca local para registrar progreso, plataforma, notas y
            colecciones sin conexión.
          </p>
          <Button
            variant="primary"
            className="w-full"
            leftIcon={<Plus className="size-4" aria-hidden="true" />}
            onClick={() => onQuickAdd('ACTIVE')}
          >
            Añadir como {activeLabel}
          </Button>
          <Button
            variant="secondary"
            className="w-full"
            leftIcon={<BookmarkPlus className="size-4" aria-hidden="true" />}
            onClick={() => onQuickAdd('PLANNED')}
          >
            Añadir a Planificado
          </Button>
        </div>
      )}
    </aside>
  );
}
