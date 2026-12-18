import { AlertTriangle, CalendarClock, Clock, Compass, RefreshCw } from 'lucide-react';
import { Link } from 'react-router';
import { Badge, CategoryBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatTrackStatus, getMediaDetailPath, getPreferredTitle } from '@/lib/media';
import { RateLimitError } from '@/services/api/rateLimiter';
import type { TitleLanguage } from '@/types/library';
import { type PersonalScheduleEntry, formatPersonalAiringWhen } from './personalScheduleHelpers';

export interface PersonalScheduleViewProps {
  items: readonly PersonalScheduleEntry[];
  nowMs: number;
  titleLanguage: TitleLanguage;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  onSwitchToAll: () => void;
}

export function PersonalScheduleView({
  items,
  nowMs,
  titleLanguage,
  isLoading,
  isError,
  error,
  onRetry,
  onSwitchToAll,
}: PersonalScheduleViewProps) {
  if (isLoading && items.length === 0) {
    return (
      <div
        aria-label="Cargando tu calendario personal"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="flex gap-3.5 rounded-2xl border border-line bg-surface p-3.5 shadow-card"
          >
            <Skeleton rounded="lg" className="aspect-[2/3] w-20 shrink-0" />
            <div className="flex-1 space-y-2.5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (isError && items.length === 0) {
    const isRateLimit = error instanceof RateLimitError;
    return (
      <section
        role="alert"
        className="flex flex-col items-center rounded-2xl border border-danger/35 bg-surface px-6 py-10 text-center shadow-card"
      >
        <AlertTriangle className="mb-3 size-6 text-danger" aria-hidden="true" />
        <h2 className="text-base font-bold text-ink">
          {isRateLimit
            ? 'Pausa temporal por límite de AniList'
            : 'No pudimos actualizar tu calendario'}
        </h2>
        <p className="mt-1 max-w-md text-sm text-ink-secondary">
          {isRateLimit
            ? 'AniList alcanzó temporalmente su límite de consultas. Espera unos segundos y reintenta.'
            : 'Ocurrió un error al consultar tus series en emisión.'}
        </p>
        <Button
          size="sm"
          variant="primary"
          className="mt-4"
          leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
          onClick={onRetry}
        >
          Reintentar
        </Button>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<CalendarClock className="size-6" aria-hidden="true" />}
        title="Sin próximos estrenos en tu seguimiento"
        description="No tienes Anime o Donghua en Viendo o Planificado con un episodio programado en este momento."
        actionLabel="Ver todos los estrenos"
        onAction={onSwitchToAll}
      />
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ entry, nextAiring }) => {
        const title = getPreferredTitle(entry.snapshot.titles, titleLanguage);
        const detailPath = getMediaDetailPath(entry.category, entry.anilistId);
        const cover = entry.snapshot.coverImage.extraLarge || entry.snapshot.coverImage.large;
        const when = formatPersonalAiringWhen(nextAiring.airingAt, nowMs);

        return (
          <article
            key={entry.id}
            className="group flex gap-3.5 rounded-2xl border border-line bg-surface p-3.5 shadow-card transition-[border-color,box-shadow] duration-200 hover:border-accent/45 hover:shadow-elevated"
          >
            <Link
              to={detailPath}
              className="aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-xl bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {cover ? (
                <img
                  src={cover}
                  alt={title}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-ink-muted">
                  <Compass className="size-5" aria-hidden="true" />
                </div>
              )}
            </Link>

            <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <CategoryBadge category={entry.category} />
                  <Badge variant={entry.status === 'ACTIVE' ? 'jade' : 'accent'}>
                    {formatTrackStatus(entry.status, entry.category)}
                  </Badge>
                </div>

                <Link
                  to={detailPath}
                  className="block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <h2 className="line-clamp-2 text-sm font-bold leading-snug text-ink transition-colors group-hover:text-accent">
                    {title}
                  </h2>
                </Link>
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-semibold text-accent">E{nextAiring.episode}</span>
                  <span className="font-medium text-ink">{when.dayTimeLabel}</span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-ink-secondary">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3 shrink-0 text-jade" aria-hidden="true" />
                    {when.countdownLabel}
                  </span>
                  <span className="rounded-md bg-elevated px-2 py-0.5 font-medium text-ink">
                    Visto E{entry.progress}
                  </span>
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
