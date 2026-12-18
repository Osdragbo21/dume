import { AlertTriangle, BookmarkPlus, CalendarClock, Check, RefreshCw } from 'lucide-react';
import { type MouseEvent } from 'react';
import { PosterCard } from '@/components/media/PosterCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { MediaCardSkeleton } from '@/components/ui/Skeleton';
import type { UpcomingSeasonCategory } from '@/hooks/useUpcomingSeason';
import { cn } from '@/lib/cn';
import type { NextAnimeSeasonInfo } from '@/lib/date';
import {
  formatCountLabel,
  formatMediaFormat,
  formatTrackStatus,
  getMediaDetailPath,
  getPreferredTitle,
} from '@/lib/media';
import { RateLimitError } from '@/services/api/rateLimiter';
import type { LibraryEntry, TitleLanguage, TrackStatus } from '@/types/library';
import type { MediaSummary } from '@/types/media';

const CATEGORY_OPTIONS: ReadonlyArray<{ value: UpcomingSeasonCategory; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'ANIME', label: 'Anime' },
  { value: 'DONGHUA', label: 'Donghua' },
];

const STATUS_BADGE_CLASSES: Record<TrackStatus, string> = {
  ACTIVE: 'border-jade/35 bg-jade-soft text-jade',
  PLANNED: 'border-accent/35 bg-accent-soft text-accent',
  COMPLETED: 'border-gold/35 bg-gold-soft text-gold',
  PAUSED: 'border-warning/35 bg-warning-soft text-warning',
  DROPPED: 'border-line-strong bg-muted-surface text-ink-secondary',
};

export interface UpcomingSeasonViewProps {
  nextSeason: NextAnimeSeasonInfo;
  items: readonly MediaSummary[];
  category: UpcomingSeasonCategory;
  titleLanguage: TitleLanguage;
  entriesMap: Readonly<Record<string, LibraryEntry>>;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onCategoryChange: (category: UpcomingSeasonCategory) => void;
  onRetry: () => void;
  onLoadMore: () => void;
  onPlanMedia: (media: MediaSummary, title: string) => void;
}

function PlanButtonSlot({
  media,
  title,
  entry,
  onPlanMedia,
}: {
  media: MediaSummary;
  title: string;
  entry: LibraryEntry | undefined;
  onPlanMedia: (media: MediaSummary, title: string) => void;
}) {
  if (entry) {
    return (
      <span
        className={cn(
          'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
          STATUS_BADGE_CLASSES[entry.status],
        )}
      >
        <Check className="size-3 shrink-0" aria-hidden="true" />
        <span>{formatTrackStatus(entry.status, entry.category)}</span>
      </span>
    );
  }

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onPlanMedia(media, title);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`Planificar ${title}`}
      className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-accent/40 bg-accent-soft px-3 text-xs font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <BookmarkPlus className="size-3.5 shrink-0" aria-hidden="true" />
      <span>+ Planificar</span>
    </button>
  );
}

export function UpcomingSeasonView({
  nextSeason,
  items,
  category,
  titleLanguage,
  entriesMap,
  isLoading,
  isError,
  error,
  hasNextPage,
  isFetchingNextPage,
  onCategoryChange,
  onRetry,
  onLoadMore,
  onPlanMedia,
}: UpcomingSeasonViewProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <CalendarClock className="size-4 text-accent" aria-hidden="true" />
          <h2 className="text-base font-bold text-ink">Estrenos de {nextSeason.label}</h2>
          <Badge variant="accent">Por popularidad</Badge>
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filtrar próxima temporada por categoría"
        >
          {CATEGORY_OPTIONS.map((option) => {
            const selected = category === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                onClick={() => onCategoryChange(option.value)}
                className={cn(
                  'min-h-10 rounded-full border px-3 text-xs font-medium cursor-pointer transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  selected
                    ? 'border-accent/50 bg-accent-soft text-accent'
                    : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <div
          aria-label="Cargando próxima temporada"
          className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
        >
          {Array.from({ length: 12 }, (_, index) => (
            <MediaCardSkeleton key={index} />
          ))}
        </div>
      ) : isError ? (
        <section
          role="alert"
          className="flex flex-col items-center justify-center rounded-2xl border border-danger/35 bg-surface px-6 py-12 text-center shadow-card"
        >
          <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
            <AlertTriangle className="size-6" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-semibold text-ink">
            {error instanceof RateLimitError
              ? 'Pausa temporal por límite de AniList'
              : 'No pudimos cargar la próxima temporada'}
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-ink-secondary">
            {error instanceof RateLimitError
              ? 'AniList alcanzó temporalmente su límite de consultas. Espera unos segundos y vuelve a intentarlo.'
              : error instanceof Error && error.message
                ? error.message
                : 'Ocurrió un error al consultar los estrenos de la próxima temporada.'}
          </p>
          <div className="mt-6">
            <Button
              variant="primary"
              leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
              onClick={onRetry}
            >
              Reintentar
            </Button>
          </div>
        </section>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="size-6" aria-hidden="true" />}
          title={`Sin estrenos registrados para ${nextSeason.label}`}
          description="Prueba cambiando la categoría o vuelve más tarde cuando AniList actualice la temporada."
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {items.map((item) => {
              const title = getPreferredTitle(item.titles, titleLanguage);
              const entry = entriesMap[item.key];
              return (
                <PosterCard
                  key={item.key}
                  className="w-full sm:w-full"
                  category={item.category}
                  title={title}
                  subtitle={`${formatMediaFormat(item.format)} · ${formatCountLabel(item)}`}
                  score={item.averageScore}
                  imageUrl={item.coverImage.extraLarge || item.coverImage.large}
                  to={getMediaDetailPath(item.category, item.anilistId)}
                  footerSlot={
                    <PlanButtonSlot
                      media={item}
                      title={title}
                      entry={entry}
                      onPlanMedia={onPlanMedia}
                    />
                  }
                />
              );
            })}
          </div>

          {hasNextPage ? (
            <div className="flex justify-center pt-2">
              <Button variant="secondary" isLoading={isFetchingNextPage} onClick={onLoadMore}>
                Cargar más estrenos
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
