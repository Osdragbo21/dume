import { ExternalLink, Heart, Plus, Smile } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { CategoryBadge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';
import { formatGenre } from '@/lib/media';
import type { MediaCategory } from '@/types/media';

export interface SplitMediaPlatformLink {
  label: string;
  url: string;
}

export interface SplitMediaCardProps {
  category: MediaCategory;
  title: string;
  studio: string;
  airingLabel: string;
  countdown: string;
  sourceLabel: string;
  score: number | null;
  rank?: number | null;
  synopsis: string;
  genres: readonly string[];
  imageUrl?: string | null;
  artStyle?: string;
  to?: string;
  statusBadge?: ReactNode;
  platformLink?: SplitMediaPlatformLink | null;
  onQuickAdd?: () => void;
  actionSlot?: ReactNode;
  className?: string;
}

/**
 * Split 2-column seasonal/schedule card: 2:3 cover + studio overlay on left,
 * countdown, score, synopsis, platform link, and genre pills on right.
 */
export function SplitMediaCard({
  category,
  title,
  studio,
  airingLabel,
  countdown,
  sourceLabel,
  score,
  rank,
  synopsis,
  genres,
  imageUrl,
  artStyle,
  to,
  statusBadge,
  platformLink,
  onQuickAdd,
  actionSlot,
  className,
}: SplitMediaCardProps) {
  const posterContent = (
    <>
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={title}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div
          aria-hidden="true"
          className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
          style={{ background: artStyle }}
        />
      )}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-canvas via-canvas/45 to-transparent"
      />

      <div className="absolute left-2.5 top-2.5">
        <CategoryBadge category={category} className="backdrop-blur-md" />
      </div>

      <div className="absolute inset-x-3 bottom-3 space-y-0.5">
        <h3 className="line-clamp-2 text-sm font-bold leading-snug text-ink">{title}</h3>
        <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-accent">
          {studio}
        </p>
      </div>
    </>
  );

  return (
    <article
      className={cn(
        'group grid shrink-0 snap-start grid-cols-[126px_1fr] overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-[border-color,box-shadow] duration-200 hover:border-accent/40 hover:shadow-elevated sm:grid-cols-[148px_1fr]',
        className,
      )}
    >
      {/* Columna izquierda: Portada 2:3 con título y estudio en scrim */}
      {to ? (
        <Link
          to={to}
          className="relative block aspect-[2/3] min-h-[210px] overflow-hidden bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
        >
          {posterContent}
        </Link>
      ) : (
        <div className="relative aspect-[2/3] min-h-[210px] overflow-hidden bg-elevated">
          {posterContent}
        </div>
      )}

      {/* Columna derecha: Cuenta regresiva, valoración, sinopsis y géneros */}
      <div className="flex min-w-0 flex-col justify-between gap-3 p-3.5 sm:p-4">
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <p className="truncate text-[11px] font-medium text-ink-muted">{airingLabel}</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="truncate font-display text-base font-bold text-ink">{countdown}</p>
                {statusBadge}
              </div>
              <p className="truncate text-[11px] text-ink-secondary">{sourceLabel}</p>
            </div>

            <div className="shrink-0 space-y-1 text-right text-xs font-semibold">
              {score !== null ? (
                <div className="inline-flex items-center justify-end gap-1 text-jade">
                  <Smile className="size-3.5" aria-hidden="true" />
                  <span>{score}%</span>
                </div>
              ) : null}
              {rank ? (
                <div className="flex items-center justify-end gap-1 text-gold">
                  <Heart className="size-3.5" aria-hidden="true" />
                  <span>#{rank}</span>
                </div>
              ) : null}
            </div>
          </div>

          <p className="line-clamp-3 text-xs leading-relaxed text-ink-secondary">{synopsis}</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {genres.slice(0, 2).map((genre) => (
              <span
                key={genre}
                className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent"
              >
                {formatGenre(genre)}
              </span>
            ))}
            {platformLink ? (
              <a
                href={platformLink.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(event) => event.stopPropagation()}
                aria-label={`Ver ${title} en ${platformLink.label}`}
                className="inline-flex min-h-7 items-center gap-1 rounded-full border border-line-strong bg-elevated px-2.5 py-0.5 text-[11px] font-semibold text-ink hover:border-accent/55 hover:text-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="max-w-[96px] truncate">{platformLink.label}</span>
                <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
              </a>
            ) : null}
          </div>

          {actionSlot ? (
            <div className="ml-auto shrink-0">{actionSlot}</div>
          ) : (
            <button
              type="button"
              onClick={onQuickAdd}
              aria-label={`Añadir ${title} a mi biblioteca`}
              title="Añadir a mi biblioteca"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-line-strong bg-elevated text-ink-secondary hover:border-jade/60 hover:bg-jade-soft hover:text-jade cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
