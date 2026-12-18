import { BookOpen, Play, Plus } from 'lucide-react';
import { Link } from 'react-router';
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
  totalCount: number | null;
  remainingText: string;
  imageUrl?: string | null;
  artStyle?: string;
  to?: string;
  onIncrement?: () => void;
  disableIncrement?: boolean;
  playEpisodeNumber?: number | null;
  onPlayEpisode?: () => void;
  readChapterNumber?: number | null;
  onReadChapter?: () => void;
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
  to,
  onIncrement,
  disableIncrement = false,
  playEpisodeNumber = null,
  onPlayEpisode,
  readChapterNumber = null,
  onReadChapter,
  className,
}: ContinueCardProps) {
  const hasTotal = totalCount !== null && totalCount > 0;
  const ratio = hasTotal
    ? Math.min(100, Math.max(4, Math.round((currentProgress / totalCount) * 100)))
    : currentProgress > 0
      ? 28
      : 0;

  const thumbnailBlock = (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-surface ring-1 ring-line shadow-card transition-[transform,box-shadow] duration-200 group-hover:-translate-y-0.5 group-hover:ring-jade/55 group-hover:shadow-elevated">
      {imageUrl ? (
        <>
          <img
            src={imageUrl}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-md"
          />
          <img
            src={imageUrl}
            alt={seriesTitle}
            loading="lazy"
            decoding="async"
            className="relative h-full w-full object-cover object-top"
          />
        </>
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
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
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
        aria-valuemax={hasTotal ? totalCount : undefined}
        aria-label={
          hasTotal
            ? `Progreso de ${seriesTitle}: ${currentProgress} de ${totalCount}`
            : `Progreso de ${seriesTitle}: ${currentProgress}`
        }
        className="absolute inset-x-0 bottom-0 h-1 bg-muted-surface/90"
      >
        <div
          className="h-full w-full origin-left bg-jade transition-transform duration-300"
          style={{ transform: `scaleX(${ratio / 100})` }}
        />
      </div>
    </div>
  );

  const titleBlock = (
    <div className="min-w-0 space-y-0.5">
      <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
        {seriesTitle}
      </p>
      <h3 className="truncate text-sm font-semibold text-ink transition-colors group-hover:text-jade">
        {episodeLabel} · {episodeTitle}
      </h3>
    </div>
  );

  return (
    <article
      className={cn('group flex w-72 shrink-0 snap-start flex-col gap-2.5 sm:w-80', className)}
    >
      {to ? (
        <Link
          to={to}
          className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {thumbnailBlock}
        </Link>
      ) : (
        thumbnailBlock
      )}

      <div className="flex items-start justify-between gap-2.5 px-0.5">
        {to ? (
          <Link
            to={to}
            className="min-w-0 flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {titleBlock}
          </Link>
        ) : (
          titleBlock
        )}

        <div className="flex shrink-0 items-center gap-1.5">
          {onPlayEpisode && playEpisodeNumber !== null && playEpisodeNumber > 0 ? (
            <Button
              size="sm"
              variant="primary"
              aria-label={`Reproducir episodio ${playEpisodeNumber} de ${seriesTitle}`}
              onClick={(event) => {
                event.stopPropagation();
                onPlayEpisode();
              }}
              leftIcon={<Play className="size-3.5 fill-current" aria-hidden="true" />}
              className="shrink-0 px-2.5"
            >
              E{playEpisodeNumber}
            </Button>
          ) : null}

          {onReadChapter && readChapterNumber !== null && readChapterNumber > 0 ? (
            <Button
              size="sm"
              variant="primary"
              aria-label={`Leer capítulo ${readChapterNumber} de ${seriesTitle}`}
              onClick={(event) => {
                event.stopPropagation();
                onReadChapter();
              }}
              leftIcon={<BookOpen className="size-3.5" aria-hidden="true" />}
              className="shrink-0 px-2.5"
            >
              Cap. {readChapterNumber}
            </Button>
          ) : null}

          <Button
            size="sm"
            variant="secondary"
            disabled={disableIncrement}
            aria-label={`Sumar +1 progreso a ${seriesTitle}`}
            onClick={(event) => {
              event.stopPropagation();
              onIncrement?.();
            }}
            leftIcon={<Plus className="size-3.5 text-jade" aria-hidden="true" />}
            className="shrink-0"
          >
            1
          </Button>
        </div>
      </div>
    </article>
  );
}
