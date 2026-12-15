import { Play, Plus } from 'lucide-react';
import { CategoryBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import type { MediaCategory } from '@/types/media';

export interface ContinueCardProps {
  category: MediaCategory;
  seriesTitle: string;
  episodeLabel: string;
  episodeTitle: string;
  currentProgress: number;
  totalCount: number;
  remainingText: string;
  imageUrl?: string | null;
  artStyle?: string;
  onIncrement?: () => void;
  className?: string;
}

/**
 * Landscape 16:9 "Continue watching/reading" card with jade progress bar and 1-tap +1 action.
 */
export function ContinueCard({
  category,
  seriesTitle,
  episodeLabel,
  episodeTitle,
  currentProgress,
  totalCount,
  remainingText,
  imageUrl,
  artStyle,
  onIncrement,
  className,
}: ContinueCardProps) {
  const ratio = totalCount > 0 ? Math.min(100, Math.max(4, Math.round((currentProgress / totalCount) * 100))) : 0;

  return (
    <article
      className={cn(
        'group flex w-72 shrink-0 snap-start flex-col gap-2.5 sm:w-80',
        className,
      )}
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-surface ring-1 ring-line shadow-card transition-[transform,box-shadow] duration-200 group-hover:-translate-y-0.5 group-hover:ring-jade/55 group-hover:shadow-elevated">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={seriesTitle}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div aria-hidden="true" className="h-full w-full" style={{ background: artStyle }} />
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-canvas/85 via-canvas/20 to-transparent"
        />

        <div className="absolute left-2.5 top-2.5">
          <CategoryBadge category={category} className="backdrop-blur-md" />
        </div>

        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
        >
          <span className="flex size-11 items-center justify-center rounded-full border border-line-strong bg-overlay/80 text-ink backdrop-blur-md transition-transform duration-200 group-hover:scale-110 group-hover:text-jade">
            <Play className="size-4.5 fill-current translate-x-0.5" />
          </span>
        </div>

        <span className="absolute right-2.5 bottom-3 rounded-md bg-overlay/85 px-2 py-0.5 text-[11px] font-semibold text-ink backdrop-blur-md">
          {remainingText}
        </span>

        {/* Barra de progreso en verde jade */}
        <div
          role="progressbar"
          aria-valuenow={currentProgress}
          aria-valuemin={0}
          aria-valuemax={totalCount}
          aria-label={`Progreso de ${seriesTitle}: ${currentProgress} de ${totalCount}`}
          className="absolute inset-x-0 bottom-0 h-1 bg-muted-surface/90"
        >
          <div
            className="h-full bg-jade transition-[width] duration-300"
            style={{ width: `${ratio}%` }}
          />
        </div>
      </div>

      <div className="flex items-start justify-between gap-2.5 px-0.5">
        <div className="min-w-0 space-y-0.5">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            {seriesTitle}
          </p>
          <h3 className="truncate text-sm font-semibold text-ink">
            {episodeLabel} · {episodeTitle}
          </h3>
        </div>

        <Button
          size="sm"
          variant="secondary"
          aria-label={`Sumar +1 progreso a ${seriesTitle}`}
          onClick={onIncrement}
          leftIcon={<Plus className="size-3.5 text-jade" aria-hidden="true" />}
          className="shrink-0"
        >
          1
        </Button>
      </div>
    </article>
  );
}
