import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { HeroSpotlight } from '@/components/media/HeroSpotlight';
import { MediaCarousel } from '@/components/media/MediaCarousel';
import { PosterCard } from '@/components/media/PosterCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { MediaCardSkeleton, Skeleton } from '@/components/ui/Skeleton';
import { Toast, type ToastMessage } from '@/components/ui/Toast';
import { toSafeReadProgress } from '@/features/detail/mangaReaderHelpers';
import { QuickAddControl } from '@/features/discover/QuickAddControl';
import { useDiscoverMedia } from '@/hooks/useDiscoverMedia';
import {
  formatMediaFormat,
  formatReleaseStatus,
  formatTrackStatus,
  getMediaDetailPath,
  getPreferredTitle,
} from '@/lib/media';
import { RateLimitError } from '@/services/api/rateLimiter';
import { useExternalSourceStore } from '@/stores/useExternalSourceStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { LibraryEntry, TrackStatus } from '@/types/library';
import type { MediaSummary } from '@/types/media';
import { DashboardContinueSection } from './DashboardContinueSection';
import { DashboardTodayReleases } from './DashboardTodayReleases';
import {
  buildHeroSlides,
  selectActiveEntries,
  selectTodayLibraryReleases,
  toMediaItemFromSummary,
} from './dashboardHelpers';

const LazyEpisodePlayerModal = lazy(() =>
  import('@/features/detail/EpisodePlayerModal').then((mod) => ({
    default: mod.EpisodePlayerModal,
  })),
);

const LazyMangaReaderModal = lazy(() => import('@/features/detail/MangaReaderModal'));

interface DashboardPlayerTarget {
  entry: LibraryEntry;
  title: string;
  initialEpisode: number;
}

interface DashboardMangaTarget {
  entry: LibraryEntry;
  title: string;
  initialChapter: number;
}

export default function DashboardPage() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [playerTarget, setPlayerTarget] = useState<DashboardPlayerTarget | null>(null);
  const [mangaTarget, setMangaTarget] = useState<DashboardMangaTarget | null>(null);

  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);
  const externalMode = useExternalSourceStore((state) => state.mode);
  const externalBaseUrl = useExternalSourceStore((state) => state.baseUrl);
  const availableMangaProviders = useExternalSourceStore((state) => state.availableMangaProviders);
  const canPlayExternal = externalMode !== 'off' && Boolean(externalBaseUrl);
  const canReadExternalManga = canPlayExternal && availableMangaProviders.length > 0;
  const entriesMap = useLibraryStore((state) => state.entries);
  const incrementProgress = useLibraryStore((state) => state.incrementProgress);
  const restoreEntry = useLibraryStore((state) => state.restoreEntry);
  const upsertMediaEntry = useLibraryStore((state) => state.upsertMediaEntry);
  const removeEntry = useLibraryStore((state) => state.removeEntry);

  const {
    items: trendingItems,
    isLoading: isTrendingLoading,
    isError: isTrendingError,
    error: trendingError,
    refetch: refetchTrending,
  } = useDiscoverMedia({
    category: 'ALL',
    sort: 'TRENDING_DESC',
    perPage: 16,
  });

  const activeEntries = useMemo(() => selectActiveEntries(entriesMap), [entriesMap]);
  const todayReleases = useMemo(() => selectTodayLibraryReleases(entriesMap), [entriesMap]);

  const handleQuickAdd = useCallback(
    async (
      media: MediaSummary,
      status: Extract<TrackStatus, 'ACTIVE' | 'PLANNED'>,
      title: string,
    ) => {
      await upsertMediaEntry({ media, status });
      const statusLabel = formatTrackStatus(status, media.category);
      setToast({
        id: `dash-add-${media.key}-${Date.now()}`,
        message: `«${title}» añadido como ${statusLabel}`,
        variant: 'success',
        actionLabel: 'Deshacer',
        onAction: () => {
          void removeEntry(media.key);
        },
      });
    },
    [upsertMediaEntry, removeEntry],
  );

  const handleIncrement = useCallback(
    async (entry: LibraryEntry, title: string) => {
      const result = await incrementProgress(entry.id);
      if (!result) {
        return;
      }

      const prefix = entry.category === 'MANGA' ? 'Cap.' : 'Ep.';
      setToast({
        id: `dash-inc-${entry.id}-${Date.now()}`,
        message: result.autoCompleted
          ? `¡Completaste «${title}» (${prefix} ${result.updated.progress})!`
          : `«${title}» actualizado a ${prefix} ${result.updated.progress}`,
        variant: 'success',
        actionLabel: 'Deshacer',
        onAction: () => {
          void restoreEntry(result.previous);
        },
      });
    },
    [incrementProgress, restoreEntry],
  );

  const handleMarkEpisodeWatched = useCallback(
    async (baseEntry: LibraryEntry, title: string, episodeNumber: number) => {
      const previous = entriesMap[baseEntry.id] ?? baseEntry;
      const total = previous.snapshot.totalEpisodes;
      const clampedEpisode =
        total !== null && total > 0 ? Math.min(episodeNumber, total) : episodeNumber;
      const nextProgress = Math.max(previous.progress, clampedEpisode);
      const isCompleted = total !== null && total > 0 && nextProgress >= total;
      const watchedSet = new Set(previous.watchedEpisodes);
      watchedSet.add(clampedEpisode);

      await upsertMediaEntry({
        media: previous.snapshot,
        progress: nextProgress,
        status: isCompleted
          ? 'COMPLETED'
          : previous.status === 'PLANNED'
            ? 'ACTIVE'
            : previous.status,
        watchedEpisodes: Array.from(watchedSet).sort((a, b) => a - b),
        completedAt: isCompleted
          ? (previous.completedAt ?? new Date().toISOString())
          : previous.completedAt,
      });

      setToast({
        id: `dash-ep-${previous.id}-${Date.now()}`,
        message: isCompleted
          ? `¡Completaste «${title}» (Ep. ${nextProgress})!`
          : `«${title}» — Episodio ${clampedEpisode} marcado como visto`,
        variant: 'success',
        actionLabel: 'Deshacer',
        onAction: () => {
          void restoreEntry(previous);
        },
      });
    },
    [entriesMap, upsertMediaEntry, restoreEntry],
  );

  const handleMarkChapterRead = useCallback(
    async (baseEntry: LibraryEntry, title: string, chapterNumber: number) => {
      const previous = entriesMap[baseEntry.id] ?? baseEntry;
      const safeChapter = toSafeReadProgress(chapterNumber);
      const total = previous.snapshot.totalChapters;
      const clampedChapter =
        total !== null && total > 0 ? Math.min(safeChapter, total) : safeChapter;
      const nextProgress = Math.max(previous.progress, clampedChapter);
      const isCompleted = total !== null && total > 0 && nextProgress >= total;

      await upsertMediaEntry({
        media: previous.snapshot,
        progress: nextProgress,
        status: isCompleted
          ? 'COMPLETED'
          : previous.status === 'PLANNED'
            ? 'ACTIVE'
            : previous.status,
        completedAt: isCompleted
          ? (previous.completedAt ?? new Date().toISOString())
          : previous.completedAt,
      });

      setToast({
        id: `dash-ch-${previous.id}-${Date.now()}`,
        message: isCompleted
          ? `¡Completaste «${title}» (Cap. ${nextProgress})!`
          : `«${title}» — Capítulo ${clampedChapter} marcado como leído`,
        variant: 'success',
        actionLabel: 'Deshacer',
        onAction: () => {
          void restoreEntry(previous);
        },
      });
    },
    [entriesMap, upsertMediaEntry, restoreEntry],
  );

  const heroSlides = useMemo(
    () =>
      buildHeroSlides(trendingItems, entriesMap, titleLanguage, (media, title) => {
        void handleQuickAdd(media, 'ACTIVE', title);
      }),
    [trendingItems, entriesMap, titleLanguage, handleQuickAdd],
  );

  return (
    <div className="space-y-12">
      {isTrendingLoading ? (
        <div aria-label="Cargando destacados" className="w-full">
          <h1 className="sr-only">Dume — Inicio</h1>
          <Skeleton rounded="sm" className="min-h-[58vh] w-full rounded-none lg:min-h-[70vh]" />
        </div>
      ) : heroSlides.length > 0 ? (
        <HeroSpotlight slides={heroSlides} />
      ) : (
        <section className="mx-auto w-full max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-24">
          <h1 className="sr-only">Dume — Inicio</h1>
          <EmptyState
            icon={<AlertTriangle className="size-6" aria-hidden="true" />}
            title="No pudimos cargar los destacados"
            description={
              trendingError instanceof RateLimitError
                ? 'AniList está en pausa temporal por límite de peticiones.'
                : 'Explora tu biblioteca local o vuelve a intentarlo.'
            }
            actionLabel="Reintentar"
            onAction={() => {
              void refetchTrending();
            }}
          />
        </section>
      )}

      <div className="mx-auto w-full max-w-[1400px] space-y-12 px-4 sm:px-6 lg:px-8">
        <DashboardContinueSection
          activeEntries={activeEntries}
          titleLanguage={titleLanguage}
          canPlayExternal={canPlayExternal}
          canReadExternalManga={canReadExternalManga}
          onIncrement={(entry, title) => {
            void handleIncrement(entry, title);
          }}
          onPlayEpisode={(entry, episodeNumber, title) => {
            setPlayerTarget({ entry, title, initialEpisode: episodeNumber });
          }}
          onReadChapter={(entry, chapterNumber, title) => {
            setMangaTarget({ entry, title, initialChapter: chapterNumber });
          }}
        />

        <DashboardTodayReleases
          todayReleases={todayReleases}
          titleLanguage={titleLanguage}
          onQuickIncrement={(entry, title) => {
            void handleIncrement(entry, title);
          }}
        />

        <section className="space-y-4">
          {isTrendingLoading ? (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
                Tendencias esta temporada
              </h2>
              <div
                aria-label="Cargando tendencias"
                className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-6"
              >
                {Array.from({ length: 6 }, (_, idx) => (
                  <MediaCardSkeleton key={idx} />
                ))}
              </div>
            </div>
          ) : isTrendingError ? (
            <div
              role="alert"
              className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-danger/35 bg-surface p-5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <p className="text-sm font-semibold text-ink">
                  {trendingError instanceof RateLimitError
                    ? 'Pausa temporal por límite de AniList'
                    : 'No se pudieron cargar las tendencias'}
                </p>
                <p className="text-xs text-ink-secondary">
                  Puedes seguir gestionando tu biblioteca local o reintentar en unos segundos.
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
                onClick={() => {
                  void refetchTrending();
                }}
              >
                Reintentar
              </Button>
            </div>
          ) : (
            <MediaCarousel
              title="Tendencias esta temporada"
              subtitle="Anime, Donghua y Manga destacados en tiempo real desde AniList."
              viewAllTo="/descubrir"
              viewAllLabel="Ver todo"
            >
              {trendingItems.map((item) => {
                const title = getPreferredTitle(item.titles, titleLanguage);
                return (
                  <PosterCard
                    key={item.key}
                    category={item.category}
                    title={title}
                    subtitle={`${formatMediaFormat(item.format)} · ${formatReleaseStatus(item.releaseStatus)}`}
                    score={item.averageScore}
                    imageUrl={item.coverImage.extraLarge || item.coverImage.large}
                    to={getMediaDetailPath(item.category, item.anilistId)}
                    footerSlot={
                      <QuickAddControl
                        media={item}
                        title={title}
                        compact
                        onQuickAdd={(media, status, label) => {
                          void handleQuickAdd(media, status, label);
                        }}
                      />
                    }
                  />
                );
              })}
            </MediaCarousel>
          )}
        </section>
      </div>

      {playerTarget ? (
        <Suspense fallback={null}>
          <LazyEpisodePlayerModal
            isOpen={true}
            media={toMediaItemFromSummary(
              (entriesMap[playerTarget.entry.id] ?? playerTarget.entry).snapshot,
            )}
            seriesTitle={playerTarget.title}
            initialEpisode={playerTarget.initialEpisode}
            fallbackEpisodes={[]}
            entry={entriesMap[playerTarget.entry.id] ?? playerTarget.entry}
            onClose={() => setPlayerTarget(null)}
            onMarkEpisodeWatched={(episodeNumber) => {
              void handleMarkEpisodeWatched(playerTarget.entry, playerTarget.title, episodeNumber);
            }}
          />
        </Suspense>
      ) : null}

      {mangaTarget ? (
        <Suspense fallback={null}>
          <LazyMangaReaderModal
            isOpen={true}
            media={toMediaItemFromSummary(
              (entriesMap[mangaTarget.entry.id] ?? mangaTarget.entry).snapshot,
            )}
            seriesTitle={mangaTarget.title}
            initialChapterNumber={mangaTarget.initialChapter}
            entry={entriesMap[mangaTarget.entry.id] ?? mangaTarget.entry}
            onClose={() => setMangaTarget(null)}
            onMarkChapterRead={(chapterNumber) => {
              void handleMarkChapterRead(mangaTarget.entry, mangaTarget.title, chapterNumber);
            }}
          />
        </Suspense>
      ) : null}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
