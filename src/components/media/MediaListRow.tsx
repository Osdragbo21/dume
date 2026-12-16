import { Smile } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { CategoryBadge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';
import { formatGenre } from '@/lib/media';
import type { MediaCategory } from '@/types/media';

export interface MediaListRowProps {
  rank: number;
  category: MediaCategory;
  title: string;
  genres: readonly string[];
  score: number | null;
  popularityLabel: string;
  formatLabel: string;
  countLabel: string;
  seasonLabel: string;
  statusLabel: string;
  imageUrl?: string | null;
  artStyle?: string;
  to?: string;
  onClick?: () => void;
  actionSlot?: ReactNode;
  className?: string;
}

/**
 * Compact ranking/list row for catalog leaderboards and library list view.
 */
export function MediaListRow({
  rank,
  category,
  title,
  genres,
  score,
  popularityLabel,
  formatLabel,
  countLabel,
  seasonLabel,
  statusLabel,
  imageUrl,
  artStyle,
  to,
  onClick,
  actionSlot,
  className,
}: MediaListRowProps) {
  const mediaAnchorClass =
    'flex min-w-0 items-center gap-3.5 text-left cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';

  const mediaInfoContent = (
    <>
      <div className="h-16 w-11 shrink-0 overflow-hidden rounded-lg bg-elevated ring-1 ring-line">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div aria-hidden="true" className="h-full w-full" style={{ background: artStyle }} />
        )}
      </div>

      <div className="min-w-0 space-y-1.5">
        <h3 className="truncate text-sm font-bold text-ink transition-colors group-hover:text-accent sm:text-base">
          {title}
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">
          <CategoryBadge category={category} />
          {genres.slice(0, 3).map((genre) => (
            <span
              key={genre}
              className="rounded-full bg-muted-surface px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
            >
              {formatGenre(genre)}
            </span>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <article
      className={cn(
        'group grid grid-cols-[auto_1fr] items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-xs transition-[border-color,background-color] duration-150 hover:border-accent/40 hover:bg-elevated/60 md:gap-4',
        actionSlot
          ? 'md:grid-cols-[52px_minmax(0,1fr)_110px_130px_130px_auto]'
          : 'md:grid-cols-[52px_minmax(0,1fr)_120px_150px_140px]',
        className,
      )}
    >
      {/* Posición */}
      <span className="font-display text-lg font-extrabold text-ink-muted tabular-nums md:text-center">
        #{rank}
      </span>

      {/* Portada + título + categoría + géneros */}
      {to ? (
        <Link to={to} className={mediaAnchorClass}>
          {mediaInfoContent}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={mediaAnchorClass}>
          {mediaInfoContent}
        </button>
      )}

      {/* Puntuación */}
      <div className="hidden md:block">
        {score !== null ? (
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-jade">
            <Smile className="size-4" aria-hidden="true" />
            <span>{score}%</span>
          </div>
        ) : (
          <span className="text-sm text-ink-muted">—</span>
        )}
        <p className="text-xs text-ink-muted">{popularityLabel}</p>
      </div>

      {/* Formato y episodios/capítulos */}
      <div className="hidden md:block">
        <p className="text-sm font-semibold text-ink">{formatLabel}</p>
        <p className="text-xs text-ink-muted">{countLabel}</p>
      </div>

      {/* Temporada y estado */}
      <div className="hidden md:block">
        <p className="text-sm font-semibold text-ink">{seasonLabel}</p>
        <p className="text-xs text-ink-muted">{statusLabel}</p>
      </div>

      {/* Acción rápida opcional fuera del enlace */}
      {actionSlot ? (
        <div className="col-span-2 flex justify-end md:col-span-1">{actionSlot}</div>
      ) : null}
    </article>
  );
}
