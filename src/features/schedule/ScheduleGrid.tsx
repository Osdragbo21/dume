import { m } from 'framer-motion';
import { AlertTriangle, CalendarDays, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router';
import { SplitMediaCard } from '@/components/media/SplitMediaCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { SplitCardSkeleton } from '@/components/ui/Skeleton';
import { QuickAddControl } from '@/features/discover/QuickAddControl';
import { formatLocalTime, formatScheduleCountdown } from '@/lib/date';
import {
  formatGenre,
  formatMediaFormat,
  formatReleaseStatus,
  getMediaDetailPath,
  getPreferredTitle,
} from '@/lib/media';
import { MOTION_DURATION, easeOutCurve } from '@/lib/motion';
import { RateLimitError } from '@/services/api/rateLimiter';
import type { LibraryEntry, TitleLanguage, TrackStatus } from '@/types/library';
import type { MediaSummary } from '@/types/media';
import type { AiringScheduleItem } from '@/types/schedule';
import { type ScheduleCategoryFilter, selectPrimaryPlatformLink } from './scheduleFilters';

export interface ScheduleGridProps {
  items: readonly AiringScheduleItem[];
  dayLabel: string;
  nowMs: number;
  titleLanguage: TitleLanguage;
  entriesMap: Record<string, LibraryEntry>;
  category: ScheduleCategoryFilter;
  onlyLibrary: boolean;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  onDisableOnlyLibrary: () => void;
  onResetCategory: () => void;
  onQuickAdd: (
    media: MediaSummary,
    status: Extract<TrackStatus, 'ACTIVE' | 'PLANNED'>,
    title: string,
  ) => void;
}

export function ScheduleGrid({
  items,
  dayLabel,
  nowMs,
  titleLanguage,
  entriesMap,
  category,
  onlyLibrary,
  isLoading,
  isError,
  error,
  onRetry,
  onDisableOnlyLibrary,
  onResetCategory,
  onQuickAdd,
}: ScheduleGridProps) {
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div
        aria-label="Cargando calendario semanal"
        className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <SplitCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (isError) {
    const isRateLimit = error instanceof RateLimitError;
    return (
      <section
        role="alert"
        className="flex flex-col items-center rounded-2xl border border-danger/35 bg-surface px-6 py-12 text-center shadow-card"
      >
        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
          <AlertTriangle className="size-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-ink">
          {isRateLimit ? 'Pausa temporal por límite de AniList' : 'No pudimos cargar el calendario'}
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-ink-secondary">
          {isRateLimit
            ? 'AniList alcanzó temporalmente su límite de consultas. Espera unos segundos y reintenta.'
            : 'Ocurrió un error al consultar los estrenos de la semana.'}
        </p>
        <Button
          variant="primary"
          className="mt-6"
          leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
          onClick={onRetry}
        >
          Reintentar
        </Button>
      </section>
    );
  }

  if (items.length === 0) {
    if (onlyLibrary) {
      return (
        <EmptyState
          icon={<CalendarDays className="size-6" aria-hidden="true" />}
          title={`Sin estrenos de tu biblioteca este ${dayLabel.toLowerCase()}`}
          description="Ninguna de tus series guardadas emite episodio este día. Puedes ver el calendario completo del catálogo."
          actionLabel="Ver todos los estrenos"
          onAction={onDisableOnlyLibrary}
        />
      );
    }

    if (category !== 'ALL') {
      return (
        <EmptyState
          icon={<CalendarDays className="size-6" aria-hidden="true" />}
          title={`Sin estrenos de ${category === 'DONGHUA' ? 'Donghua' : 'Anime'} este ${dayLabel.toLowerCase()}`}
          description="Prueba seleccionando todas las categorías para ver los demás lanzamientos del día."
          actionLabel="Mostrar todos los estrenos"
          onAction={onResetCategory}
        />
      );
    }

    return (
      <EmptyState
        icon={<CalendarDays className="size-6" aria-hidden="true" />}
        title={`Sin estrenos programados para el ${dayLabel.toLowerCase()}`}
        description="Explora el catálogo completo de AniList para descubrir nuevas series en emisión."
        actionLabel="Explorar catálogo"
        onAction={() => navigate('/descubrir')}
      />
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {items.map((item, index) => {
        const title = getPreferredTitle(item.media.titles, titleLanguage);
        const entry = entriesMap[item.media.key];
        const countdownState = formatScheduleCountdown(item.airingAt, nowMs);
        const platformLink = selectPrimaryPlatformLink(item, entry?.preferredPlatform);
        const localTime = formatLocalTime(item.airingAt);

        return (
          <m.div
            key={item.scheduleId}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: MOTION_DURATION.normal,
              ease: easeOutCurve,
              delay: index < 9 ? index * 0.02 : 0,
            }}
          >
            <SplitMediaCard
              className="h-full w-full"
              category={item.media.category}
              title={title}
              studio={formatMediaFormat(item.media.format)}
              airingLabel={`Ep. ${item.episode} · ${localTime}`}
              countdown={countdownState.label}
              statusBadge={
                countdownState.isAired ? <Badge variant="jade">Emitido</Badge> : undefined
              }
              sourceLabel={formatReleaseStatus(item.media.releaseStatus)}
              score={item.media.averageScore}
              synopsis={
                item.media.genres.slice(0, 3).map(formatGenre).join(' · ') ||
                'Estreno semanal en AniList'
              }
              genres={item.media.genres}
              imageUrl={item.media.coverImage.extraLarge || item.media.coverImage.large}
              to={getMediaDetailPath(item.media.category, item.media.anilistId)}
              platformLink={platformLink}
              actionSlot={
                <QuickAddControl media={item.media} title={title} onQuickAdd={onQuickAdd} />
              }
            />
          </m.div>
        );
      })}
    </div>
  );
}
