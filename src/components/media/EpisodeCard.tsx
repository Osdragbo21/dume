import { Calendar, CheckCircle2, ChevronDown, ChevronUp, ExternalLink, Play } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { EpisodeSynopsisBody } from './EpisodeSynopsisBody';

export interface EpisodeCardProps {
  number: number;
  seriesTitle: string;
  title: string;
  airedAt?: string | null;
  duration?: string | null;
  synopsis: string;
  userProgress: number;
  hideEpisodeSpoilers: boolean;
  isFiller?: boolean;
  isRecap?: boolean;
  imageUrl?: string | null;
  artStyle?: string;
  streamUrl?: string | null;
  isExpanded?: boolean;
  isLoadingSynopsis?: boolean;
  hasDetailedSynopsis?: boolean;
  onToggleExpand?: () => void;
  onMarkWatched?: (episodeNumber: number) => void;
  onPlayEpisode?: (episodeNumber: number) => void;
  id?: string;
  highlighted?: boolean;
  tabIndex?: number;
  className?: string;
}

/**
 * Interactive 16:9 episode card supporting lazy Jikan synopsis expansion and anti-spoiler protection.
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
  isRecap = false,
  imageUrl,
  artStyle,
  streamUrl,
  isExpanded = false,
  isLoadingSynopsis = false,
  hasDetailedSynopsis = true,
  onToggleExpand,
  onMarkWatched,
  onPlayEpisode,
  id,
  highlighted = false,
  tabIndex,
  className,
}: EpisodeCardProps) {
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const isLazyMode = Boolean(onToggleExpand);
  const isWatched = number <= userProgress;
  const isSpoilerGuarded = hideEpisodeSpoilers && number > userProgress && !spoilerRevealed;

  return (
    <article
      id={id}
      tabIndex={tabIndex}
      data-episode-number={number}
      data-highlighted={highlighted ? 'true' : undefined}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-[border-color,box-shadow] duration-200 hover:border-accent/45 hover:shadow-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        highlighted && 'border-accent ring-2 ring-accent/70 shadow-elevated',
        className,
      )}
    >
      <div className="relative aspect-video w-full overflow-hidden bg-elevated">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={`E${number} — ${title}`}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="h-full w-full bg-gradient-to-br from-elevated via-surface to-muted-surface"
            style={artStyle ? { background: artStyle } : undefined}
          />
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-black/25 bg-gradient-to-t from-canvas/85 via-canvas/20 to-transparent"
        />

        <div className="pointer-events-none absolute left-2.5 top-2.5 z-20 flex flex-wrap items-center gap-1.5">
          {isWatched ? (
            <Badge variant="jade" className="backdrop-blur-md">
              <CheckCircle2 className="size-3" aria-hidden="true" />
              Visto
            </Badge>
          ) : null}
          {isFiller ? <Badge variant="warning">Relleno</Badge> : null}
          {isRecap ? <Badge variant="accent">Recap</Badge> : null}
        </div>

        {onPlayEpisode ? (
          <button
            type="button"
            aria-label={`Reproducir episodio ${number}`}
            onClick={() => onPlayEpisode(number)}
            className="group/play absolute inset-0 z-10 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          >
            <span className="flex size-11 items-center justify-center rounded-full border border-line-strong bg-overlay/85 text-ink shadow-card backdrop-blur-md transition-all duration-150 group-hover/play:scale-105 group-hover/play:border-accent group-hover/play:bg-accent group-hover/play:text-on-accent group-focus-visible/play:scale-105 group-focus-visible/play:border-accent group-focus-visible/play:bg-accent group-focus-visible/play:text-on-accent">
              <Play className="size-4 fill-current translate-x-0.5" aria-hidden="true" />
            </span>
          </button>
        ) : streamUrl ? (
          <a
            href={streamUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Abrir episodio ${number} en enlace oficial`}
            className="group/play absolute inset-0 z-10 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          >
            <span className="flex size-11 items-center justify-center rounded-full border border-line-strong bg-overlay/85 text-ink shadow-card backdrop-blur-md transition-all duration-150 group-hover/play:scale-105 group-hover/play:border-accent group-hover/play:bg-accent group-hover/play:text-on-accent group-focus-visible/play:scale-105 group-focus-visible/play:border-accent group-focus-visible/play:bg-accent group-focus-visible/play:text-on-accent">
              <Play className="size-4 fill-current translate-x-0.5" aria-hidden="true" />
            </span>
          </a>
        ) : null}

        {duration ? (
          <span className="pointer-events-none absolute right-2.5 bottom-2.5 z-20 rounded-md bg-overlay/85 px-2 py-0.5 text-[11px] font-semibold text-ink backdrop-blur-md">
            {duration}
          </span>
        ) : null}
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

        <div
          className={cn(
            'flex flex-wrap items-center gap-2 text-xs text-ink-muted',
            airedAt ? 'justify-between' : 'justify-end',
          )}
        >
          {airedAt ? (
            <span className="inline-flex items-center gap-1">
              <Calendar className="size-3.5" aria-hidden="true" />
              {airedAt}
            </span>
          ) : null}

          {isLazyMode ? (
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={onToggleExpand}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-accent hover:bg-accent-soft cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span>{isExpanded ? 'Ocultar sinopsis' : 'Ver sinopsis'}</span>
              {isExpanded ? (
                <ChevronUp className="size-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-3.5" aria-hidden="true" />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMobileExpanded((prev) => !prev)}
              className="text-xs font-semibold text-accent hover:underline cursor-pointer lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
            >
              {mobileExpanded ? 'Ocultar resumen' : 'Ver resumen'}
            </button>
          )}
        </div>

        {isLazyMode ? (
          <>
            {isExpanded ? (
              <div className="border-t border-line pt-3">
                <EpisodeSynopsisBody
                  synopsis={synopsis}
                  isSpoilerGuarded={isSpoilerGuarded}
                  isLoadingSynopsis={isLoadingSynopsis}
                  hasDetailedSynopsis={hasDetailedSynopsis}
                  onRevealSpoiler={() => setSpoilerRevealed(true)}
                />
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <div className="flex flex-wrap items-center gap-2">
                {onPlayEpisode ? (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => onPlayEpisode(number)}
                    leftIcon={<Play className="size-3.5" aria-hidden="true" />}
                  >
                    Reproducir
                  </Button>
                ) : null}

                <Button
                  size="sm"
                  variant={isWatched ? 'secondary' : onPlayEpisode ? 'secondary' : 'primary'}
                  onClick={() => onMarkWatched?.(number)}
                  leftIcon={<CheckCircle2 className="size-3.5" aria-hidden="true" />}
                >
                  {isWatched ? 'Episodio visto' : `Marcar E${number}`}
                </Button>
              </div>

              {streamUrl ? (
                <a
                  href={streamUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-line bg-elevated px-2.5 text-xs font-medium text-ink-secondary hover:border-accent/50 hover:text-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span>Enlace</span>
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      {!isLazyMode ? (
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
              {airedAt ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                  <Calendar className="size-3" aria-hidden="true" />
                  {airedAt}
                </span>
              ) : null}
            </div>

            <h4 className="line-clamp-2 text-sm font-bold leading-snug text-ink">
              E{number} — {title}
            </h4>

            <EpisodeSynopsisBody
              synopsis={synopsis}
              isSpoilerGuarded={isSpoilerGuarded}
              isLoadingSynopsis={false}
              hasDetailedSynopsis={true}
              onRevealSpoiler={() => setSpoilerRevealed(true)}
            />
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
            {duration ? (
              <span className="text-xs font-medium text-ink-muted">{duration}</span>
            ) : null}
          </div>
        </div>
      ) : null}
    </article>
  );
}
