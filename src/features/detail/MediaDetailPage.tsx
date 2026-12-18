import { AlertTriangle, Compass, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { PageContainer } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { Toast, type ToastMessage } from '@/components/ui/Toast';
import { useMediaDetail, useMergedStreamingLinks } from '@/hooks/useMediaDetail';
import { formatTrackStatus, getPreferredTitle } from '@/lib/media';
import { RateLimitError } from '@/services/api/rateLimiter';
import { useExternalSourceStore } from '@/stores/useExternalSourceStore';
import { useLibraryStore, type UpsertMediaEntryInput } from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { TrackStatus } from '@/types/library';
import type { MediaItem, MediaSummary } from '@/types/media';
import { MediaChaptersTab } from './MediaChaptersTab';
import { MediaDetailHero } from './MediaDetailHero';
import { MediaDetailSkeleton } from './MediaDetailSkeleton';
import { MediaEpisodesTab } from './MediaEpisodesTab';
import { MediaNewsTab } from './MediaNewsTab';
import { MediaOverviewSection } from './MediaOverviewSection';
import { MediaRelationsRecsTab } from './MediaRelationsRecsTab';
import { MediaTrackingPanel } from './MediaTrackingPanel';
import { parseDetailAnilistId, toMediaSummary } from './detailHelpers';
import { toSafeReadProgress } from './mangaReaderHelpers';

type DetailTab = 'overview' | 'episodes' | 'chapters' | 'recommendations' | 'news';

function MediaDetailContent({
  media,
  initialTab = 'overview',
}: {
  media: MediaItem;
  initialTab?: DetailTab;
}) {
  const [activeTab, setActiveTab] = useState<DetailTab>(() => {
    if (initialTab === 'episodes' && media.category !== 'MANGA') return 'episodes';
    if (initialTab === 'chapters' && media.category === 'MANGA') return 'chapters';
    return 'overview';
  });
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);
  const hideEpisodeSpoilers = usePreferencesStore((state) => state.hideEpisodeSpoilers);
  const externalMode = useExternalSourceStore((state) => state.mode);
  const externalBaseUrl = useExternalSourceStore((state) => state.baseUrl);
  const availableMangaProviders = useExternalSourceStore((state) => state.availableMangaProviders);

  const entry = useLibraryStore((state) => state.entries[media.key]);
  const upsertMediaEntry = useLibraryStore((state) => state.upsertMediaEntry);
  const incrementProgress = useLibraryStore((state) => state.incrementProgress);
  const restoreEntry = useLibraryStore((state) => state.restoreEntry);
  const toggleFavorite = useLibraryStore((state) => state.toggleFavorite);
  const removeEntry = useLibraryStore((state) => state.removeEntry);

  const { links: streamingLinks, isEnriching: isEnrichingLinks } = useMergedStreamingLinks(media);

  const title = getPreferredTitle(media.titles, titleLanguage);
  const isManga = media.category === 'MANGA';
  const canReadExternalManga =
    isManga &&
    externalMode !== 'off' &&
    Boolean(externalBaseUrl) &&
    availableMangaProviders.length > 0;
  const effectiveTab: DetailTab =
    activeTab === 'chapters' && !canReadExternalManga ? 'overview' : activeTab;

  const relatedRecsCount = useMemo(() => {
    const relationKeys = (media.relations ?? []).map(
      (rel) => `${rel.relationType}:${rel.media.key}`,
    );
    const recKeys = (media.recommendations ?? []).map((rec) => rec.key);
    return new Set([...relationKeys, ...recKeys]).size;
  }, [media.recommendations, media.relations]);

  const detailTabs = useMemo<readonly TabItem<DetailTab>[]>(() => {
    const recTab: TabItem<DetailTab> = {
      value: 'recommendations',
      label: 'Relaciones y recs',
      badge: relatedRecsCount > 0 ? relatedRecsCount : undefined,
    };

    if (isManga) {
      return [
        { value: 'overview', label: 'Información' },
        ...(canReadExternalManga ? [{ value: 'chapters' as const, label: 'Capítulos' }] : []),
        recTab,
        { value: 'news', label: 'Noticias' },
      ];
    }

    return [
      { value: 'overview', label: 'Información' },
      { value: 'episodes', label: 'Episodios' },
      recTab,
      { value: 'news', label: 'Noticias' },
    ];
  }, [isManga, canReadExternalManga, relatedRecsCount]);

  const handleQuickAdd = useCallback(
    async (status: Extract<TrackStatus, 'ACTIVE' | 'PLANNED'>) => {
      await upsertMediaEntry({ media: toMediaSummary(media), status });
      const statusLabel = formatTrackStatus(status, media.category);
      setToast({
        id: `detail-add-${media.key}-${Date.now()}`,
        message: `«${title}» añadido como ${statusLabel}`,
        variant: 'success',
        actionLabel: 'Deshacer',
        onAction: () => {
          void removeEntry(media.key);
        },
      });
    },
    [media, title, upsertMediaEntry, removeEntry],
  );

  const handleIncrement = useCallback(async () => {
    const result = await incrementProgress(media.key);
    if (!result) {
      return;
    }

    const prefix = isManga ? 'Cap.' : 'Ep.';
    setToast({
      id: `detail-inc-${media.key}-${Date.now()}`,
      message: result.autoCompleted
        ? `¡Completaste «${title}» (${prefix} ${result.updated.progress})!`
        : `«${title}» actualizado a ${prefix} ${result.updated.progress}`,
      variant: 'success',
      actionLabel: 'Deshacer',
      onAction: () => {
        void restoreEntry(result.previous);
      },
    });
  }, [media.key, isManga, title, incrementProgress, restoreEntry]);

  const handleUpdateEntry = useCallback(
    async (input: Partial<UpsertMediaEntryInput>) => {
      await upsertMediaEntry({
        media: toMediaSummary(media),
        ...input,
      });
    },
    [media, upsertMediaEntry],
  );

  const handleRemove = useCallback(async () => {
    const removed = await removeEntry(media.key);
    if (!removed) {
      return;
    }

    setToast({
      id: `detail-rem-${media.key}-${Date.now()}`,
      message: `«${title}» eliminado de tu biblioteca`,
      variant: 'info',
      actionLabel: 'Deshacer',
      onAction: () => {
        void restoreEntry(removed);
      },
    });
  }, [media.key, title, removeEntry, restoreEntry]);

  const handleMarkEpisodeWatched = useCallback(
    async (episodeNumber: number) => {
      const total = media.totalEpisodes;
      const clampedEpisode =
        total !== null && total > 0 ? Math.min(episodeNumber, total) : episodeNumber;

      if (!entry) {
        const isCompleted = total !== null && total > 0 && clampedEpisode >= total;
        await upsertMediaEntry({
          media: toMediaSummary(media),
          progress: clampedEpisode,
          status: isCompleted ? 'COMPLETED' : 'ACTIVE',
          watchedEpisodes: Array.from({ length: clampedEpisode }, (_, idx) => idx + 1),
          completedAt: isCompleted ? new Date().toISOString() : null,
        });
        setToast({
          id: `detail-ep-add-${media.key}-${Date.now()}`,
          message: `«${title}» añadido en Ep. ${clampedEpisode}`,
          variant: 'success',
          actionLabel: 'Deshacer',
          onAction: () => {
            void removeEntry(media.key);
          },
        });
        return;
      }

      const previous = entry;
      const nextProgress = Math.max(previous.progress, clampedEpisode);
      const isCompleted = total !== null && total > 0 && nextProgress >= total;
      const watchedSet = new Set(previous.watchedEpisodes);
      watchedSet.add(clampedEpisode);

      await upsertMediaEntry({
        media: toMediaSummary(media),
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
        id: `detail-ep-${media.key}-${Date.now()}`,
        message: isCompleted
          ? `¡Completaste «${title}» (Ep. ${nextProgress})!`
          : `Episodio ${clampedEpisode} marcado como visto`,
        variant: 'success',
        actionLabel: 'Deshacer',
        onAction: () => {
          void restoreEntry(previous);
        },
      });
    },
    [media, entry, title, upsertMediaEntry, removeEntry, restoreEntry],
  );

  const handleMarkChapterRead = useCallback(
    async (chapterNumber: number) => {
      const safeChapter = toSafeReadProgress(chapterNumber);
      const total = media.totalChapters;
      const clampedChapter =
        total !== null && total > 0 ? Math.min(safeChapter, total) : safeChapter;

      if (!entry) {
        const isCompleted = total !== null && total > 0 && clampedChapter >= total;
        await upsertMediaEntry({
          media: toMediaSummary(media),
          progress: clampedChapter,
          status: isCompleted ? 'COMPLETED' : 'ACTIVE',
          completedAt: isCompleted ? new Date().toISOString() : null,
        });
        setToast({
          id: `detail-ch-add-${media.key}-${Date.now()}`,
          message: `«${title}» añadido en Cap. ${clampedChapter}`,
          variant: 'success',
          actionLabel: 'Deshacer',
          onAction: () => {
            void removeEntry(media.key);
          },
        });
        return;
      }

      const previous = entry;
      const nextProgress = Math.max(previous.progress, clampedChapter);
      const isCompleted = total !== null && total > 0 && nextProgress >= total;

      await upsertMediaEntry({
        media: toMediaSummary(media),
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
        id: `detail-ch-${media.key}-${Date.now()}`,
        message: isCompleted
          ? `¡Completaste «${title}» (Cap. ${nextProgress})!`
          : `Capítulo ${clampedChapter} marcado como leído`,
        variant: 'success',
        actionLabel: 'Deshacer',
        onAction: () => {
          void restoreEntry(previous);
        },
      });
    },
    [media, entry, title, upsertMediaEntry, removeEntry, restoreEntry],
  );

  const handleQuickAddSummary = useCallback(
    async (
      summary: MediaSummary,
      status: Extract<TrackStatus, 'ACTIVE' | 'PLANNED'>,
      summaryTitle: string,
    ) => {
      await upsertMediaEntry({ media: summary, status });
      const statusLabel = formatTrackStatus(status, summary.category);
      setToast({
        id: `detail-rel-add-${summary.key}-${Date.now()}`,
        message: `«${summaryTitle}» añadido como ${statusLabel}`,
        variant: 'success',
        actionLabel: 'Deshacer',
        onAction: () => {
          void removeEntry(summary.key);
        },
      });
    },
    [upsertMediaEntry, removeEntry],
  );

  return (
    <div className="space-y-8">
      <MediaDetailHero media={media} titleLanguage={titleLanguage} />

      <div className="mx-auto grid w-full max-w-[1400px] gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-8">
        <div className="min-w-0 space-y-6">
          <div className="min-w-0 max-w-full overflow-hidden">
            <Tabs
              items={detailTabs}
              value={effectiveTab}
              onChange={setActiveTab}
              layoutId={`detail-tabs-${media.key}`}
              ariaLabel="Secciones de la ficha"
            />
          </div>

          {effectiveTab === 'overview' ? (
            <MediaOverviewSection
              media={media}
              mediaTitle={title}
              streamingLinks={streamingLinks}
              isEnrichingLinks={isEnrichingLinks}
            />
          ) : null}

          {effectiveTab === 'episodes' && !isManga ? (
            <MediaEpisodesTab
              media={media}
              seriesTitle={title}
              entry={entry}
              hideEpisodeSpoilers={hideEpisodeSpoilers}
              onMarkEpisodeWatched={(epNumber) => {
                void handleMarkEpisodeWatched(epNumber);
              }}
            />
          ) : null}

          {effectiveTab === 'chapters' && canReadExternalManga ? (
            <MediaChaptersTab
              media={media}
              seriesTitle={title}
              entry={entry}
              onMarkChapterRead={(chapterNumber) => {
                void handleMarkChapterRead(chapterNumber);
              }}
            />
          ) : null}

          {effectiveTab === 'recommendations' ? (
            <MediaRelationsRecsTab
              media={media}
              titleLanguage={titleLanguage}
              onQuickAdd={(summary, status, summaryTitle) => {
                void handleQuickAddSummary(summary, status, summaryTitle);
              }}
            />
          ) : null}

          {effectiveTab === 'news' ? <MediaNewsTab media={media} seriesTitle={title} /> : null}
        </div>

        <MediaTrackingPanel
          media={media}
          title={title}
          entry={entry}
          streamingLinks={streamingLinks}
          onQuickAdd={(status) => {
            void handleQuickAdd(status);
          }}
          onIncrement={() => {
            void handleIncrement();
          }}
          onUpdateEntry={handleUpdateEntry}
          onToggleFavorite={() => {
            void toggleFavorite(media.key);
          }}
          onRemove={() => {
            void handleRemove();
          }}
        />
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default function MediaDetailPage() {
  const { category, anilistId } = useParams<{ category: string; anilistId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const parsedId = parseDetailAnilistId(anilistId);
  const rawTab = searchParams.get('tab');
  const requestedTab: DetailTab =
    rawTab === 'episodes' ? 'episodes' : rawTab === 'chapters' ? 'chapters' : 'overview';

  const detailQuery = useMediaDetail(parsedId);

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [category, anilistId]);

  if (parsedId === null) {
    return (
      <PageContainer>
        <h1 className="sr-only">Detalle de obra</h1>
        <EmptyState
          icon={<Compass className="size-7" aria-hidden="true" />}
          title="Identificador de obra no válido"
          description="El enlace solicitado no contiene un ID válido de AniList."
          actionLabel="Volver a Descubrir"
          onAction={() => navigate('/descubrir')}
        />
      </PageContainer>
    );
  }

  if (detailQuery.isLoading) {
    return (
      <>
        <h1 className="sr-only">Cargando ficha de obra</h1>
        <MediaDetailSkeleton />
      </>
    );
  }

  if (detailQuery.isError) {
    const isRateLimit = detailQuery.error instanceof RateLimitError;
    return (
      <PageContainer>
        <section
          role="alert"
          className="flex flex-col items-center rounded-2xl border border-danger/35 bg-surface px-6 py-12 text-center shadow-card"
        >
          <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
            <AlertTriangle className="size-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold text-ink">
            {isRateLimit ? 'Pausa temporal por límite de AniList' : 'No pudimos cargar la ficha'}
          </h1>
          <p className="mt-1.5 max-w-md text-sm text-ink-secondary">
            {isRateLimit
              ? 'AniList alcanzó temporalmente su límite de consultas. Espera unos segundos y reintenta.'
              : 'Ocurrió un error al obtener los detalles de esta obra.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button
              variant="primary"
              leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
              onClick={() => {
                void detailQuery.refetch();
              }}
            >
              Reintentar
            </Button>
            <Button variant="secondary" onClick={() => navigate('/descubrir')}>
              Volver a Descubrir
            </Button>
          </div>
        </section>
      </PageContainer>
    );
  }

  if (!detailQuery.data) {
    return (
      <PageContainer>
        <h1 className="sr-only">Detalle de obra</h1>
        <EmptyState
          icon={<Compass className="size-7" aria-hidden="true" />}
          title="Obra no encontrada"
          description="No encontramos este título en AniList o fue retirado del catálogo."
          actionLabel="Volver a Descubrir"
          onAction={() => navigate('/descubrir')}
        />
      </PageContainer>
    );
  }

  return (
    <MediaDetailContent
      key={`${category ?? ''}:${anilistId ?? ''}:${detailQuery.data.key}:${requestedTab}`}
      media={detailQuery.data}
      initialTab={requestedTab}
    />
  );
}
