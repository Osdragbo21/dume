import { m } from 'framer-motion';
import { BookmarkPlus, Check, Plus } from 'lucide-react';
import type { MouseEvent } from 'react';
import { cn } from '@/lib/cn';
import { formatTrackStatus } from '@/lib/media';
import { MOTION_DURATION, easeOutCurve } from '@/lib/motion';
import { useLibraryStore } from '@/stores/useLibraryStore';
import type { TrackStatus } from '@/types/library';
import type { MediaSummary } from '@/types/media';

export interface QuickAddControlProps {
  media: MediaSummary;
  title: string;
  compact?: boolean;
  onQuickAdd: (
    media: MediaSummary,
    status: Extract<TrackStatus, 'ACTIVE' | 'PLANNED'>,
    title: string,
  ) => void;
}

const STATUS_BADGE_CLASSES: Record<TrackStatus, string> = {
  ACTIVE: 'border-jade/35 bg-jade-soft text-jade',
  PLANNED: 'border-accent/35 bg-accent-soft text-accent',
  COMPLETED: 'border-gold/35 bg-gold-soft text-gold',
  PAUSED: 'border-warning/35 bg-warning-soft text-warning',
  DROPPED: 'border-line-strong bg-muted-surface text-ink-secondary',
};

/**
 * Displays real-time library membership or 1-tap quick-add actions without triggering card navigation.
 */
export function QuickAddControl({
  media,
  title,
  compact = false,
  onQuickAdd,
}: QuickAddControlProps) {
  const entry = useLibraryStore((state) => state.entries[media.key]);

  const handleClick = (
    event: MouseEvent<HTMLButtonElement>,
    status: Extract<TrackStatus, 'ACTIVE' | 'PLANNED'>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    onQuickAdd(media, status, title);
  };

  if (entry) {
    const statusLabel = formatTrackStatus(entry.status, entry.category);
    return (
      <m.span
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: MOTION_DURATION.fast, ease: easeOutCurve }}
        className={cn(
          'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
          STATUS_BADGE_CLASSES[entry.status],
        )}
      >
        <Check className="size-3 shrink-0" aria-hidden="true" />
        <span>{statusLabel}</span>
      </m.span>
    );
  }

  const activeLabel = media.category === 'MANGA' ? 'Leyendo' : 'Viendo';

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={(event) => handleClick(event, 'ACTIVE')}
        aria-label={`Añadir ${title} como ${activeLabel}`}
        className={cn(
          'inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border border-jade/35 bg-jade-soft font-semibold text-jade hover:bg-jade hover:text-on-jade cursor-pointer transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          compact ? 'flex-1 px-2.5 text-[11px]' : 'px-3 text-xs',
        )}
      >
        <Plus className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{activeLabel}</span>
      </button>

      <button
        type="button"
        onClick={(event) => handleClick(event, 'PLANNED')}
        aria-label={`Añadir ${title} a Planificado`}
        title="Añadir a Planificado"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-elevated text-ink-secondary hover:border-accent/50 hover:bg-accent-soft hover:text-accent cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <BookmarkPlus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
