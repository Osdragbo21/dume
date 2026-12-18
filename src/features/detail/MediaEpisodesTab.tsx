import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ChevronLeft, ChevronRight, Info, RefreshCw, Tv } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { EpisodeCard } from '@/components/media/EpisodeCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useEpisodeDetail, useMediaEpisodes } from '@/hooks/useMediaDetail';
import { mediaQueryKeys } from '@/lib/queryClient';
import { RateLimitError } from '@/services/api/rateLimiter';
import { isSingleEntryAnime } from '@/services/mediaService';
import { useExternalSourceStore } from '@/stores/useExternalSourceStore';
import type { EpisodeListResult, EpisodeSummary } from '@/types/episode';
import type { LibraryEntry } from '@/types/library';
import type { MediaItem } from '@/types/media';
import { EpisodePlayerModal } from './EpisodePlayerModal';
import {
  buildEpisodePageBlocks,
  formatEpisodeDate,
  formatEpisodeDuration,
  resolveEpisodeJumpTarget,
} from './detailHelpers';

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
  highlighted?: boolean;
}

function DetailEpisodeItem({
  media,
  seriesTitle,
  episode,
  userProgress,
  hideEpisodeSpoilers,
  onMarkWatched,
  onPlayEpisode,
  highlighted = false,
}: DetailEpisodeItemProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const detailQuery = useEpisodeDetail({
    malId: media.malId,
    episode,
    releaseStatus: media.releaseStatus,
    enabled: isExpanded && episode.hasDetailedSynopsis,
  });

  const detail = detailQuery.data;
  const fallbackDurationSeconds =
    typeof media.durationMinutes === 'number' && media.durationMinutes > 0
      ? media.durationMinutes * 60
      : null;
  const fallbackImageUrl =
    media.bannerImage ?? media.coverImage.extraLarge ?? media.coverImage.large ?? null;

  return (
    <EpisodeCard
      id={`episode-card-${episode.number}`}
      tabIndex={highlighted ? -1 : undefined}
      highlighted={highlighted}
      number={episode.number}
      seriesTitle={seriesTitle}
      title={episode.title}
      airedAt={formatEpisodeDate(detail?.airedAt ?? episode.airedAt, media.releaseStatus)}
      duration={formatEpisodeDuration(
        detail?.durationSeconds ?? episode.durationSeconds ?? fallbackDurationSeconds,
      )}
      synopsis={detail?.synopsis ?? ''}
      userProgress={userProgress}
      hideEpisodeSpoilers={hideEpisodeSpoilers}
      isFiller={episode.isFiller}
      isRecap={episode.isRecap}
      imageUrl={detail?.thumbnail ?? episode.thumbnail ?? fallbackImageUrl}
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

const HIGHLIGHT_DURATION_MS = 2500;
const DEFAULT_EPISODE_PAGE_SIZE = 100;

function focusEpisodeCardElement(episodeNumber: number): void {
  if (typeof document === 'undefined') {
    return;
  }
  const element = document.getElementById(`episode-card-${episodeNumber}`);
  if (!element) {
    return;
  }
  element.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  element.focus({ preventScroll: true });
}

function MediaEpisodesTabContent({
  media,
  seriesTitle,
  entry,
  hideEpisodeSpoilers,
  onMarkEpisodeWatched,
}: MediaEpisodesTabProps) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [playingEpisodeNumber, setPlayingEpisodeNumber] = useState<number | null>(null);
  const [manualRetryFailed, setManualRetryFailed] = useState(false);
  const [jumpInput, setJumpInput] = useState('');
  const [jumpRequest, setJumpRequest] = useState<{
    episode: number;
    adjustmentCount: number;
  } | null>(null);

  const externalBaseUrl = useExternalSourceStore((state) => state.baseUrl);
  const canPlayExternal = Boolean(externalBaseUrl) && media.category !== 'MANGA';

  const episodesQuery = useMediaEpisodes({
    media,
    page,
    enabled: true,
  });

  const data = episodesQuery.data;
  const episodes = useMemo(() => data?.items ?? [], [data?.items]);
  const lastPage = data?.lastPage ?? 1;
  const episodeQueryKeyId = media.malId ?? media.key;

  const matchedJumpEpisode =
    jumpRequest !== null &&
    !episodesQuery.isLoading &&
    episodes.some((ep) => ep.number === jumpRequest.episode)
      ? jumpRequest.episode
      : null;

  useEffect(() => {
    if (matchedJumpEpisode === null || typeof window === 'undefined') {
      return;
    }

    const rafId =
      typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(() => focusEpisodeCardElement(matchedJumpEpisode))
        : null;
    if (rafId === null) {
      focusEpisodeCardElement(matchedJumpEpisode);
    }

    const timer = window.setTimeout(() => {
      setJumpRequest((current) => (current?.episode === matchedJumpEpisode ? null : current));
    }, HIGHLIGHT_DURATION_MS);

    return () => {
      if (rafId !== null && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
      window.clearTimeout(timer);
    };
  }, [matchedJumpEpisode]);

  useEffect(() => {
    if (
      jumpRequest === null ||
      matchedJumpEpisode !== null ||
      episodesQuery.isLoading ||
      episodes.length === 0 ||
      typeof window === 'undefined'
    ) {
      return;
    }

    const firstEp = episodes[0]!.number;
    const lastEp = episodes[episodes.length - 1]!.number;
    let nextPage: number | null = null;

    if (jumpRequest.adjustmentCount < 2) {
      if (jumpRequest.episode > lastEp && page < lastPage) {
        nextPage = Math.min(lastPage, page + 1);
      } else if (jumpRequest.episode < firstEp && page > 1) {
        nextPage = Math.max(1, page - 1);
      }
    }

    const timer = window.setTimeout(() => {
      if (nextPage !== null) {
        setJumpRequest((current) =>
          current
            ? { episode: current.episode, adjustmentCount: current.adjustmentCount + 1 }
            : null,
        );
        setPage(nextPage);
      } else {
        setJumpRequest(null);
      }
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [jumpRequest, matchedJumpEpisode, episodesQuery.isLoading, episodes, page, lastPage]);

  const knownPagesSnapshot = useMemo(() => {
    const map = new Map<number, EpisodeSummary[]>();
    if (data && episodes.length > 0) {
      map.set(data.currentPage, episodes);
    }
    for (let p = 1; p <= lastPage; p += 1) {
      if (map.has(p)) {
        continue;
      }
      const cached = queryClient.getQueryData<EpisodeListResult>(
        mediaQueryKeys.episodes(episodeQueryKeyId, p),
      );
      if (cached && cached.items.length > 0) {
        map.set(p, cached.items);
      }
    }
    return map;
  }, [data, episodes, lastPage, queryClient, episodeQueryKeyId]);

  const detectedPageSize = useMemo(() => {
    if (data && data.currentPage < data.lastPage && episodes.length > 0) {
      return episodes.length;
    }
    for (const [pageNumber, items] of knownPagesSnapshot.entries()) {
      if (pageNumber < lastPage && items.length > 0) {
        return items.length;
      }
    }
    return DEFAULT_EPISODE_PAGE_SIZE;
  }, [data, episodes.length, knownPagesSnapshot, lastPage]);

  const pageBlocks = useMemo(() => {
    const pageOne = knownPagesSnapshot.get(1);
    const inferredFirst =
      pageOne && pageOne.length > 0
        ? pageOne[0]!.number
        : episodes.length > 0
          ? Math.max(0, episodes[0]!.number - (page - 1) * detectedPageSize)
          : 1;
    return buildEpisodePageBlocks(
      lastPage,
      detectedPageSize,
      inferredFirst,
      media.totalEpisodes,
      knownPagesSnapshot,
    );
  }, [knownPagesSnapshot, episodes, page, detectedPageSize, lastPage, media.totalEpisodes]);

  const handleJumpSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number.parseInt(jumpInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return;
    }

    const resolution = resolveEpisodeJumpTarget({
      targetEpisode: parsed,
      currentPage: page,
      lastPage,
      pageSize: detectedPageSize,
      currentItems: episodes,
      knownPages: knownPagesSnapshot,
    });

    setJumpRequest({ episode: parsed, adjustmentCount: 0 });
    if (resolution.page !== page) {
      setPage(resolution.page);
    }
    setJumpInput('');
  };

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

  const isSingleEntry = isSingleEntryAnime(media);
  const isFallback =
    !isSingleEntry && (media.malId === null || data?.source === 'ANILIST_FALLBACK');
  const isNoMalId = isFallback && (data?.fallbackReason === 'NO_MAL_ID' || media.malId === null);
  const isJikanUnavailable =
    isFallback && !isNoMalId && data?.fallbackReason === 'JIKAN_UNAVAILABLE';

  const handleManualRetry = async () => {
    setManualRetryFailed(false);
    const result = await episodesQuery.refetch();
    if (result.data?.fallbackReason === 'JIKAN_UNAVAILABLE' || result.isError) {
      setManualRetryFailed(true);
    }
  };

  if (episodes.length === 0) {
    return (
      <EmptyState
        icon={<Tv className="size-6" aria-hidden="true" />}
        title="Sin episodios disponibles"
        description="Todavía no hay episodios registrados para esta obra."
      />
    );
  }

  const hasMultiplePages = Boolean(
    data && (data.lastPage > 1 || data.hasNextPage || data.currentPage > 1),
  );

  return (
    <div className="space-y-5">
      {hasMultiplePages ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="episode-block-select"
              className="text-xs font-medium text-ink-secondary"
            >
              Bloque
            </label>
            <select
              id="episode-block-select"
              aria-label="Bloque de episodios"
              value={page}
              onChange={(event) => {
                setJumpRequest(null);
                setPage(Number.parseInt(event.target.value, 10));
              }}
              className="min-h-9 rounded-xl border border-line bg-elevated px-3 text-xs font-medium text-ink focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {pageBlocks.map((block) => (
                <option key={block.page} value={block.page}>
                  {block.label}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleJumpSubmit} className="flex items-center gap-1.5">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={media.totalEpisodes ?? undefined}
              value={jumpInput}
              onChange={(event) => setJumpInput(event.target.value)}
              aria-label="Ir al ep. #"
              placeholder="Ir al ep. #"
              className="h-9 w-26 rounded-xl border border-line bg-elevated px-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent tabular-nums"
            />
            <Button type="submit" size="sm" variant="secondary">
              Ir
            </Button>
          </form>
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
            highlighted={matchedJumpEpisode === episode.number}
          />
        ))}
      </div>

      {isNoMalId ? (
        <div
          role="note"
          className="flex items-center gap-2 rounded-xl border border-line bg-elevated/50 px-3.5 py-2 text-xs text-ink-muted"
        >
          <Info className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
          <p>
            Este título no cuenta con ficha enlazada en MyAnimeList; mostramos los episodios desde
            AniList.
          </p>
        </div>
      ) : isJikanUnavailable ? (
        <div
          role="note"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-elevated/50 px-3.5 py-2 text-xs text-ink-muted"
        >
          <p>
            {manualRetryFailed
              ? 'MyAnimeList/Jikan sigue sin responder. Mostramos la lista base desde AniList.'
              : 'MyAnimeList/Jikan no respondió a tiempo; mostramos la lista base de AniList.'}
          </p>
          <Button
            size="sm"
            variant="ghost"
            isLoading={episodesQuery.isFetching}
            leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
            onClick={() => {
              void handleManualRetry();
            }}
          >
            Reintentar
          </Button>
        </div>
      ) : null}

      {hasMultiplePages && data ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
          <Button
            size="sm"
            variant="secondary"
            disabled={page <= 1}
            leftIcon={<ChevronLeft className="size-4" aria-hidden="true" />}
            onClick={() => {
              setJumpRequest(null);
              setPage((prev) => Math.max(1, prev - 1));
            }}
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
            onClick={() => {
              setJumpRequest(null);
              setPage((prev) => prev + 1);
            }}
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

export function MediaEpisodesTab(props: MediaEpisodesTabProps) {
  return <MediaEpisodesTabContent key={props.media.key} {...props} />;
}
