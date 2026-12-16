import { AlertTriangle, ChevronLeft, ChevronRight, Info, RefreshCw, Tv } from 'lucide-react';
import { useState } from 'react';
import { EpisodeCard } from '@/components/media/EpisodeCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useEpisodeDetail, useMediaEpisodes } from '@/hooks/useMediaDetail';
import { RateLimitError } from '@/services/api/rateLimiter';
import { useExternalSourceStore } from '@/stores/useExternalSourceStore';
import type { EpisodeSummary } from '@/types/episode';
import type { LibraryEntry } from '@/types/library';
import type { MediaItem } from '@/types/media';
import { EpisodePlayerModal } from './EpisodePlayerModal';
import { formatEpisodeDate, formatEpisodeDuration } from './detailHelpers';

export interface MediaEpisodesTabProps {
  media: MediaItem;
  seriesTitle: string;
  entry: LibraryEntry | undefined;
  hideEpisodeSpoilers: boolean;
  onMarkEpisodeWatched: (episodeNumber: number) => void;
}

interface DetailEpisodeItemProps {
  media: MediaItem;
  seriesTitle: string;
  episode: EpisodeSummary;
  userProgress: number;
  hideEpisodeSpoilers: boolean;
  onMarkWatched: (episodeNumber: number) => void;
  onPlayEpisode?: (episodeNumber: number) => void;
}

function DetailEpisodeItem({
  media,
  seriesTitle,
  episode,
  userProgress,
  hideEpisodeSpoilers,
  onMarkWatched,
  onPlayEpisode,
}: DetailEpisodeItemProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const detailQuery = useEpisodeDetail({
    malId: media.malId,
    episode,
    releaseStatus: media.releaseStatus,
    enabled: isExpanded && episode.hasDetailedSynopsis,
  });

  const detail = detailQuery.data;

  return (
    <EpisodeCard
      number={episode.number}
      seriesTitle={seriesTitle}
      title={episode.title}
      airedAt={formatEpisodeDate(detail?.airedAt ?? episode.airedAt)}
      duration={formatEpisodeDuration(detail?.durationSeconds ?? null)}
      synopsis={detail?.synopsis ?? ''}
      userProgress={userProgress}
      hideEpisodeSpoilers={hideEpisodeSpoilers}
      isFiller={episode.isFiller}
      isRecap={episode.isRecap}
      imageUrl={detail?.thumbnail ?? episode.thumbnail}
      streamUrl={detail?.streamUrl ?? episode.streamUrl}
      isExpanded={isExpanded}
      isLoadingSynopsis={detailQuery.isLoading}
      hasDetailedSynopsis={episode.hasDetailedSynopsis}
      onToggleExpand={() => setIsExpanded((prev) => !prev)}
      onMarkWatched={onMarkWatched}
      onPlayEpisode={onPlayEpisode}
    />
  );
}

export function MediaEpisodesTab({
  media,
  seriesTitle,
  entry,
  hideEpisodeSpoilers,
  onMarkEpisodeWatched,
}: MediaEpisodesTabProps) {
  const [page, setPage] = useState(1);
  const [playingEpisodeNumber, setPlayingEpisodeNumber] = useState<number | null>(null);
  const externalBaseUrl = useExternalSourceStore((state) => state.baseUrl);
  const canPlayExternal = Boolean(externalBaseUrl) && media.category !== 'MANGA';

  const episodesQuery = useMediaEpisodes({
    media,
    page,
    enabled: true,
  });

  if (episodesQuery.isLoading) {
    return (
      <div aria-label="Cargando episodios" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="overflow-hidden rounded-2xl border border-line bg-surface p-3 space-y-3"
          >
            <Skeleton rounded="lg" className="aspect-video w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  if (episodesQuery.isError) {
    const isRateLimit = episodesQuery.error instanceof RateLimitError;
    return (
      <section
        role="alert"
        className="flex flex-col items-center rounded-2xl border border-danger/35 bg-surface px-6 py-10 text-center"
      >
        <AlertTriangle className="mb-3 size-6 text-danger" aria-hidden="true" />
        <h3 className="text-base font-bold text-ink">
          {isRateLimit ? 'Pausa temporal por límite de Jikan' : 'No pudimos cargar los episodios'}
        </h3>
        <p className="mt-1 max-w-md text-sm text-ink-secondary">
          {isRateLimit
            ? 'Jikan alcanzó temporalmente su límite de peticiones. Espera un instante y vuelve a intentarlo.'
            : 'Ocurrió un error al consultar la lista de episodios.'}
        </p>
        <Button
          size="sm"
          variant="primary"
          className="mt-4"
          leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
          onClick={() => {
            void episodesQuery.refetch();
          }}
        >
          Reintentar
        </Button>
      </section>
    );
  }

  const data = episodesQuery.data;
  const episodes = data?.items ?? [];
  const isFallback = media.malId === null || data?.source === 'ANILIST_FALLBACK';
  const isNoMalId = data?.fallbackReason === 'NO_MAL_ID' || media.malId === null;
  const isJikanUnavailable = isFallback && !isNoMalId;

  if (episodes.length === 0) {
    return (
      <EmptyState
        icon={<Tv className="size-6" aria-hidden="true" />}
        title="Sin episodios disponibles"
        description="Todavía no hay episodios registrados para esta obra."
      />
    );
  }

  return (
    <div className="space-y-5">
      {isFallback ? (
        <div
          role="note"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/30 bg-accent-soft/45 px-4 py-3 text-xs text-ink-secondary"
        >
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            <p>
              {isJikanUnavailable
                ? 'MyAnimeList/Jikan no respondió a tiempo. Mostramos la lista base de episodios desde AniList.'
                : 'Este título no cuenta con ficha enlazada en MyAnimeList. Mostramos la lista base de episodios desde AniList sin sinopsis externas detalladas.'}
            </p>
          </div>

          {isJikanUnavailable ? (
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
              onClick={() => {
                void episodesQuery.refetch();
              }}
            >
              Reintentar
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {episodes.map((episode) => (
          <DetailEpisodeItem
            key={episode.number}
            media={media}
            seriesTitle={seriesTitle}
            episode={episode}
            userProgress={entry?.progress ?? 0}
            hideEpisodeSpoilers={hideEpisodeSpoilers}
            onMarkWatched={onMarkEpisodeWatched}
            onPlayEpisode={canPlayExternal ? setPlayingEpisodeNumber : undefined}
          />
        ))}
      </div>

      {data && (data.hasNextPage || data.currentPage > 1) ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
          <Button
            size="sm"
            variant="secondary"
            disabled={page <= 1}
            leftIcon={<ChevronLeft className="size-4" aria-hidden="true" />}
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
          >
            Anterior
          </Button>
          <span className="text-xs font-medium text-ink-secondary tabular-nums">
            Página {data.currentPage} de {data.lastPage}
          </span>
          <Button
            size="sm"
            variant="secondary"
            disabled={!data.hasNextPage}
            rightIcon={<ChevronRight className="size-4" aria-hidden="true" />}
            onClick={() => setPage((prev) => prev + 1)}
          >
            Siguiente
          </Button>
        </div>
      ) : null}

      <EpisodePlayerModal
        isOpen={playingEpisodeNumber !== null}
        media={media}
        seriesTitle={seriesTitle}
        initialEpisode={playingEpisodeNumber ?? 1}
        fallbackEpisodes={episodes}
        entry={entry}
        onClose={() => setPlayingEpisodeNumber(null)}
        onMarkEpisodeWatched={onMarkEpisodeWatched}
      />
    </div>
  );
}
