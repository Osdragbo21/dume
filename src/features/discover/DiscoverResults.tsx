import { m } from 'framer-motion';
import { AlertTriangle, Compass, RefreshCw } from 'lucide-react';
import { MediaListRow } from '@/components/media/MediaListRow';
import { PosterCard } from '@/components/media/PosterCard';
import { SplitMediaCard } from '@/components/media/SplitMediaCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListRowSkeleton, MediaCardSkeleton, SplitCardSkeleton } from '@/components/ui/Skeleton';
import { formatAiringCountdown } from '@/lib/date';
import {
  formatCountLabel,
  formatGenre,
  formatMediaFormat,
  formatReleaseStatus,
  getMediaDetailPath,
  getPreferredTitle,
} from '@/lib/media';
import { MOTION_DURATION, easeOutCurve } from '@/lib/motion';
import { RateLimitError } from '@/services/api/rateLimiter';
import type { TitleLanguage, TrackStatus } from '@/types/library';
import type { MediaSummary } from '@/types/media';
import { QuickAddControl } from './QuickAddControl';
import type { DiscoverViewMode } from './discoverSearchParams';

export interface DiscoverResultsProps {
  items: MediaSummary[];
  view: DiscoverViewMode;
  titleLanguage: TitleLanguage;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onRetry: () => void;
  onClearFilters: () => void;
  onLoadMore: () => void;
  onQuickAdd: (
    media: MediaSummary,
    status: Extract<TrackStatus, 'ACTIVE' | 'PLANNED'>,
    title: string,
  ) => void;
}

function DiscoverSkeletons({ view }: { view: DiscoverViewMode }) {
  if (view === 'split') {
    return (
      <div aria-label="Cargando resultados" className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 6 }, (_, index) => (
          <SplitCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (view === 'ranking') {
    return (
      <div aria-label="Cargando ranking" className="space-y-2.5">
        {Array.from({ length: 8 }, (_, index) => (
          <ListRowSkeleton key={index} />
        ))}
      </div>
    );
  }

  return (
    <div
      aria-label="Cargando pósters"
      className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
    >
      {Array.from({ length: 12 }, (_, index) => (
        <MediaCardSkeleton key={index} />
      ))}
    </div>
  );
}

export function DiscoverResults({
  items,
  view,
  titleLanguage,
  isLoading,
  isError,
  error,
  hasNextPage,
  isFetchingNextPage,
  onRetry,
  onClearFilters,
  onLoadMore,
  onQuickAdd,
}: DiscoverResultsProps) {
  if (isLoading) {
    return <DiscoverSkeletons view={view} />;
  }

  if (isError) {
    const isRateLimit = error instanceof RateLimitError;
    return (
      <section
        role="alert"
        className="flex flex-col items-center justify-center rounded-2xl border border-danger/35 bg-surface px-6 py-12 text-center shadow-card"
      >
        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
          <AlertTriangle className="size-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-ink">
          {isRateLimit ? 'Pausa temporal por límite de AniList' : 'No pudimos cargar el catálogo'}
        </h2>
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-secondary">
          {isRateLimit
            ? 'AniList alcanzó temporalmente su límite de consultas. Espera unos segundos y vuelve a intentarlo.'
            : error instanceof Error && error.message
              ? error.message
              : 'Ocurrió un error de conexión al consultar AniList.'}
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
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Compass className="size-6" aria-hidden="true" />}
        title="Sin resultados para esta búsqueda"
        description="Prueba con otro título o limpia los filtros activos para volver a ver las tendencias."
        actionLabel="Limpiar filtros"
        onAction={onClearFilters}
      />
    );
  }

  return (
    <div className="space-y-6">
      {view === 'posters' ? (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((item, index) => {
            const title = getPreferredTitle(item.titles, titleLanguage);
            return (
              <m.div
                key={item.key}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: MOTION_DURATION.normal,
                  ease: easeOutCurve,
                  delay: index < 12 ? index * 0.02 : 0,
                }}
              >
                <PosterCard
                  className="w-full sm:w-full"
                  category={item.category}
                  title={title}
                  subtitle={`${formatMediaFormat(item.format)} · ${formatCountLabel(item)}`}
                  score={item.averageScore}
                  imageUrl={item.coverImage.extraLarge || item.coverImage.large}
                  to={getMediaDetailPath(item.category, item.anilistId)}
                  footerSlot={
                    <QuickAddControl media={item} title={title} compact onQuickAdd={onQuickAdd} />
                  }
                />
              </m.div>
            );
          })}
        </div>
      ) : null}

      {view === 'split' ? (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item, index) => {
            const title = getPreferredTitle(item.titles, titleLanguage);
            const airingLabel = item.nextAiring
              ? `Episodio ${item.nextAiring.episode}`
              : formatReleaseStatus(item.releaseStatus);
            const countdown = item.nextAiring
              ? formatAiringCountdown(item.nextAiring.airingAt)
              : formatCountLabel(item);

            return (
              <m.div
                key={item.key}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: MOTION_DURATION.normal,
                  ease: easeOutCurve,
                  delay: index < 12 ? index * 0.02 : 0,
                }}
              >
                <SplitMediaCard
                  category={item.category}
                  title={title}
                  studio={formatMediaFormat(item.format)}
                  airingLabel={airingLabel}
                  countdown={countdown}
                  sourceLabel={formatReleaseStatus(item.releaseStatus)}
                  score={item.averageScore}
                  rank={index + 1}
                  synopsis={
                    item.genres.slice(0, 3).map(formatGenre).join(' · ') || 'Catálogo AniList'
                  }
                  genres={item.genres}
                  imageUrl={item.coverImage.extraLarge || item.coverImage.large}
                  to={getMediaDetailPath(item.category, item.anilistId)}
                  actionSlot={
                    <QuickAddControl media={item} title={title} onQuickAdd={onQuickAdd} />
                  }
                />
              </m.div>
            );
          })}
        </div>
      ) : null}

      {view === 'ranking' ? (
        <div className="space-y-2.5">
          {items.map((item, index) => {
            const title = getPreferredTitle(item.titles, titleLanguage);
            return (
              <MediaListRow
                key={item.key}
                rank={index + 1}
                category={item.category}
                title={title}
                genres={item.genres}
                score={item.averageScore}
                popularityLabel={item.averageScore !== null ? 'Valoración' : 'Sin puntuación'}
                formatLabel={formatMediaFormat(item.format)}
                countLabel={formatCountLabel(item)}
                seasonLabel={
                  item.nextAiring
                    ? `Ep. ${item.nextAiring.episode}`
                    : formatReleaseStatus(item.releaseStatus)
                }
                statusLabel={formatReleaseStatus(item.releaseStatus)}
                imageUrl={item.coverImage.large || item.coverImage.extraLarge}
                to={getMediaDetailPath(item.category, item.anilistId)}
                actionSlot={<QuickAddControl media={item} title={title} onQuickAdd={onQuickAdd} />}
              />
            );
          })}
        </div>
      ) : null}

      {hasNextPage ? (
        <div className="flex justify-center pt-2">
          <Button variant="secondary" isLoading={isFetchingNextPage} onClick={onLoadMore}>
            Cargar más
          </Button>
        </div>
      ) : null}
    </div>
  );
}
