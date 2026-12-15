import { Calendar, CheckCircle2, Eye, Play, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

export interface EpisodeCardProps {
  number: number;
  seriesTitle: string;
  title: string;
  airedAt: string;
  duration: string;
  synopsis: string;
  userProgress: number;
  hideEpisodeSpoilers: boolean;
  isFiller?: boolean;
  imageUrl?: string | null;
  artStyle?: string;
  onMarkWatched?: (episodeNumber: number) => void;
  className?: string;
}

/**
 * Interactive 16:9 episode card inspired by streaming episode grids.
 * Displays thumbnail + title at rest and expands synopsis/actions on hover, focus, or toggle,
 * respecting anti-spoiler blurring when `number > userProgress`.
 */
export function EpisodeCard({
  number,
  seriesTitle,
  title,
  airedAt,
  duration,
  synopsis,
  userProgress,
  hideEpisodeSpoilers,
  isFiller = false,
  imageUrl,
  artStyle,
  onMarkWatched,
  className,
}: EpisodeCardProps) {
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const isWatched = number <= userProgress;
  const isSpoilerGuarded = hideEpisodeSpoilers && number > userProgress && !spoilerRevealed;

  return (
    <article
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-[border-color,box-shadow] duration-200 hover:border-accent/45 hover:shadow-elevated',
        className,
      )}
    >
      {/* Vista en reposo: miniatura 16:9 + título */}
      <div className="relative aspect-video w-full overflow-hidden bg-elevated">
        {imageUrl ? (
          <img src={imageUrl} alt={`E${number} — ${title}`} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div aria-hidden="true" className="h-full w-full" style={{ background: artStyle }} />
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-canvas/80 via-transparent to-transparent"
        />

        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          {isWatched ? (
            <Badge variant="jade" className="backdrop-blur-md">
              <CheckCircle2 className="size-3" aria-hidden="true" />
              Visto
            </Badge>
          ) : null}
          {isFiller ? <Badge variant="warning">Relleno</Badge> : null}
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <span className="flex size-10 items-center justify-center rounded-full border border-line-strong bg-overlay/80 text-ink backdrop-blur-md">
            <Play className="size-4 fill-current translate-x-0.5" />
          </span>
        </div>

        <span className="absolute right-2.5 bottom-2.5 rounded-md bg-overlay/85 px-2 py-0.5 text-[11px] font-semibold text-ink backdrop-blur-md">
          {duration}
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            {seriesTitle}
          </p>
          <h3 className="line-clamp-2 text-sm font-bold leading-snug text-ink">
            E{number} — {title}
          </h3>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1">
            <Calendar className="size-3.5" aria-hidden="true" />
            {airedAt}
          </span>

          <button
            type="button"
            onClick={() => setMobileExpanded((prev) => !prev)}
            className="text-xs font-semibold text-accent hover:underline cursor-pointer lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
          >
            {mobileExpanded ? 'Ocultar resumen' : 'Ver resumen'}
          </button>
        </div>
      </div>

      {/* Panel interactivo (visible en hover/focus en desktop, o desplegado en móvil) */}
      <div
        className={cn(
          'flex flex-col justify-between gap-3 border-t border-line bg-elevated p-4 transition-opacity duration-200',
          mobileExpanded ? 'flex' : 'hidden',
          'lg:flex lg:absolute lg:inset-0 lg:border-t-0 lg:opacity-0 lg:pointer-events-none lg:group-hover:opacity-100 lg:group-hover:pointer-events-auto lg:group-focus-within:opacity-100 lg:group-focus-within:pointer-events-auto',
        )}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">
              {seriesTitle}
            </p>
            <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
              <Calendar className="size-3" aria-hidden="true" />
              {airedAt}
            </span>
          </div>

          <h4 className="line-clamp-2 text-sm font-bold leading-snug text-ink">
            E{number} — {title}
          </h4>

          {isSpoilerGuarded ? (
            <div className="space-y-2 rounded-xl border border-line bg-surface/80 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-gold">
                <ShieldAlert className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Resumen oculto (anti-spoilers)</span>
              </div>
              <p aria-hidden="true" className="line-clamp-2 select-none text-xs text-ink-muted blur-[4px]">
                {synopsis}
              </p>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Eye className="size-3.5" aria-hidden="true" />}
                onClick={() => setSpoilerRevealed(true)}
              >
                Revelar sinopsis
              </Button>
            </div>
          ) : (
            <p className="line-clamp-4 text-xs leading-relaxed text-ink-secondary">{synopsis}</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <Button
            size="sm"
            variant={isWatched ? 'secondary' : 'primary'}
            onClick={() => onMarkWatched?.(number)}
            leftIcon={<CheckCircle2 className="size-3.5" aria-hidden="true" />}
          >
            {isWatched ? 'Episodio visto' : `Marcar E${number}`}
          </Button>
          <span className="text-xs font-medium text-ink-muted">{duration}</span>
        </div>
      </div>
    </article>
  );
}
