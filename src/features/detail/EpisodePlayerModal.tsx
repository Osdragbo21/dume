import { AnimatePresence, m } from 'framer-motion';
import { AlertTriangle, Cloud, RefreshCw, Tv, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { getExternalSourcePresets } from '@/config/externalSourcePresets';
import {
  useExternalEpisodeSources,
  useExternalEpisodes,
  useExternalMatchSearch,
} from '@/hooks/useExternalPlayer';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { MOTION_DURATION, easeOutCurve } from '@/lib/motion';
import {
  buildSearchQueryCandidates,
  selectBestExternalMatch,
} from '@/services/api/externalSources/matcher';
import { buildSlugOverrideKey, useExternalSourceStore } from '@/stores/useExternalSourceStore';
import type { EpisodeSummary } from '@/types/episode';
import type { ExternalSourceLanguage, ExternalVideoSource } from '@/types/externalSource';
import type { LibraryEntry } from '@/types/library';
import type { MediaItem } from '@/types/media';
import { EpisodePlayerToolbar } from './EpisodePlayerToolbar';
import { ExternalMatchPicker } from './ExternalMatchPicker';
import { ExternalVideoSurface } from './ExternalVideoSurface';
import {
  buildSourceSelectionKey,
  computeEpisodeBounds,
  computeEpisodeNeighbors,
  describeExternalPlayerError,
  resolveCloudFallbackProvider,
  resolveEffectiveEmbedSandbox,
  resolveEffectiveLanguageAndSources,
  resolveInitialPlayerProvider,
  resolveNextAlternateProvider,
  resolveNextFallbackSource,
  shouldOfferCloudFallback,
} from './externalPlayerHelpers';

export interface EpisodePlayerModalProps {
  isOpen: boolean;
  media: MediaItem;
  seriesTitle: string;
  initialEpisode: number;
  fallbackEpisodes: EpisodeSummary[];
  entry: LibraryEntry | undefined;
  onClose: () => void;
  onMarkEpisodeWatched: (episodeNumber: number) => void;
}

type EpisodePlayerDialogProps = Omit<EpisodePlayerModalProps, 'isOpen'>;

function EpisodePlayerDialog({
  media,
  seriesTitle,
  initialEpisode,
  fallbackEpisodes,
  entry,
  onClose,
  onMarkEpisodeWatched,
}: EpisodePlayerDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const mode = useExternalSourceStore((state) => state.mode);
  const baseUrl = useExternalSourceStore((state) => state.baseUrl);
  const preferredProvider = useExternalSourceStore((state) => state.preferredProvider);
  const availableProviders = useExternalSourceStore((state) => state.availableProviders);
  const slugOverrides = useExternalSourceStore((state) => state.slugOverrides);
  const savedMediaPref = useExternalSourceStore((state) => state.mediaPlaybackPrefs[media.key]);
  const embedSandboxByServer = useExternalSourceStore((state) => state.embedSandboxByServer);
  const setMode = useExternalSourceStore((state) => state.setMode);
  const setSlugOverride = useExternalSourceStore((state) => state.setSlugOverride);
  const clearSlugOverride = useExternalSourceStore((state) => state.clearSlugOverride);
  const setMediaPlaybackPref = useExternalSourceStore((state) => state.setMediaPlaybackPref);
  const setServerEmbedSandbox = useExternalSourceStore((state) => state.setServerEmbedSandbox);

  const [activeEpisode, setActiveEpisode] = useState(initialEpisode);
  const [activeProvider, setActiveProvider] = useState(() =>
    resolveInitialPlayerProvider({
      savedProvider: savedMediaPref?.provider,
      preferredProvider,
      availableProviders,
      mode,
      mediaCategory: media.category,
    }),
  );
  const [customQuery, setCustomQuery] = useState<string | null>(null);
  const [isMatchPickerOpen, setIsMatchPickerOpen] = useState(false);
  const [preferredLanguage, setPreferredLanguage] = useState<ExternalSourceLanguage>(
    () => savedMediaPref?.language ?? 'SUB',
  );
  const [serverSelection, setServerSelection] = useState<{
    scope: string;
    key: string;
  } | null>(null);
  const [failedSourcesState, setFailedSourcesState] = useState<{
    scope: string;
    keys: string[];
  }>({ scope: '', keys: [] });
  const [manualRetryNonce, setManualRetryNonce] = useState(0);

  useFocusTrap(dialogRef, true);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const defaultQuery = useMemo(
    () => buildSearchQueryCandidates(media)[0] ?? seriesTitle,
    [media, seriesTitle],
  );
  const effectiveQuery = customQuery ?? defaultQuery;
  const overrideKey = buildSlugOverrideKey(media.key, activeProvider);
  const currentOverrideSlug = slugOverrides[overrideKey] ?? null;

  const searchQuery = useExternalMatchSearch({
    baseUrl,
    mode,
    provider: activeProvider,
    query: effectiveQuery,
    enabled: Boolean(baseUrl),
  });

  const searchResults = useMemo(() => searchQuery.data?.results ?? [], [searchQuery.data?.results]);
  const matchedItem = useMemo(
    () => selectBestExternalMatch(media, searchResults, currentOverrideSlug),
    [media, searchResults, currentOverrideSlug],
  );
  const resolvedSlug = currentOverrideSlug ?? matchedItem?.slug ?? null;

  const episodesQuery = useExternalEpisodes({
    baseUrl,
    mode,
    provider: activeProvider,
    slug: resolvedSlug,
    enabled: Boolean(baseUrl && resolvedSlug),
  });

  const sourcesQuery = useExternalEpisodeSources({
    baseUrl,
    mode,
    provider: activeProvider,
    slug: resolvedSlug,
    episodeNumber: activeEpisode,
    enabled: Boolean(baseUrl && resolvedSlug),
  });

  const selectionScope = `${activeProvider}:${resolvedSlug ?? ''}:${activeEpisode}`;
  const selectedServerKey = serverSelection?.scope === selectionScope ? serverSelection.key : null;

  const { effectiveLanguage, availableLanguages, filteredSources } = useMemo(
    () => resolveEffectiveLanguageAndSources(sourcesQuery.data?.sources ?? [], preferredLanguage),
    [sourcesQuery.data?.sources, preferredLanguage],
  );

  const activeSource = useMemo(() => {
    if (filteredSources.length === 0) {
      return null;
    }
    if (selectedServerKey) {
      const matched = filteredSources.find(
        (source) => buildSourceSelectionKey(source) === selectedServerKey,
      );
      if (matched) {
        return matched;
      }
    }
    return filteredSources[0] ?? null;
  }, [filteredSources, selectedServerKey]);

  const activeSourceKey = activeSource ? buildSourceSelectionKey(activeSource) : null;
  const failedScope = `${selectionScope}:${effectiveLanguage}`;
  const failedSourceKeys = useMemo(
    () => new Set(failedSourcesState.scope === failedScope ? failedSourcesState.keys : []),
    [failedSourcesState, failedScope],
  );
  const nextFallbackSource = useMemo(
    () => resolveNextFallbackSource(filteredSources, activeSourceKey, failedSourceKeys),
    [filteredSources, activeSourceKey, failedSourceKeys],
  );
  const activeEmbedSandboxEnabled = activeSource
    ? resolveEffectiveEmbedSandbox(activeSource, embedSandboxByServer)
    : true;

  const markSourceFailed = useCallback(
    (sourceKey: string) => {
      setFailedSourcesState((prev) => {
        const currentKeys = prev.scope === failedScope ? prev.keys : [];
        if (currentKeys.includes(sourceKey)) {
          return prev.scope === failedScope ? prev : { scope: failedScope, keys: currentKeys };
        }
        return {
          scope: failedScope,
          keys: [...currentKeys, sourceKey],
        };
      });
    },
    [failedScope],
  );

  const handlePlaybackFatalError = useCallback(
    (failedSource: ExternalVideoSource) => {
      markSourceFailed(buildSourceSelectionKey(failedSource));
    },
    [markSourceFailed],
  );

  const handleTryNextSource = useCallback(() => {
    if (!nextFallbackSource) {
      return;
    }
    if (activeSourceKey) {
      markSourceFailed(activeSourceKey);
    }
    setServerSelection({
      scope: selectionScope,
      key: buildSourceSelectionKey(nextFallbackSource),
    });
  }, [activeSourceKey, markSourceFailed, nextFallbackSource, selectionScope]);

  const handleSelectServerKey = useCallback(
    (key: string) => {
      setFailedSourcesState((prev) => {
        if (prev.scope !== failedScope || !prev.keys.includes(key)) {
          return prev;
        }
        return {
          scope: failedScope,
          keys: prev.keys.filter((existingKey) => existingKey !== key),
        };
      });
      setManualRetryNonce((prev) => prev + 1);
      setServerSelection({ scope: selectionScope, key });
    },
    [failedScope, selectionScope],
  );

  const handleToggleEmbedSandbox = useCallback(() => {
    if (!activeSource) {
      return;
    }
    setServerEmbedSandbox(activeSource.server, !activeEmbedSandboxEnabled, activeSource.url);
  }, [activeEmbedSandboxEnabled, activeSource, setServerEmbedSandbox]);

  const alternateProvider = useMemo(
    () =>
      resolveNextAlternateProvider({
        activeProvider,
        availableProviders,
        mode,
      }),
    [activeProvider, availableProviders, mode],
  );

  const episodeBounds = useMemo(
    () =>
      computeEpisodeBounds(
        activeEpisode,
        episodesQuery.data?.episodes ?? [],
        fallbackEpisodes,
        media.totalEpisodes,
      ),
    [activeEpisode, episodesQuery.data?.episodes, fallbackEpisodes, media.totalEpisodes],
  );

  const { prevEpisode, nextEpisode } = useMemo(
    () =>
      computeEpisodeNeighbors(
        activeEpisode,
        episodesQuery.data?.episodes ?? [],
        fallbackEpisodes,
        media.totalEpisodes,
      ),
    [activeEpisode, episodesQuery.data?.episodes, fallbackEpisodes, media.totalEpisodes],
  );

  const isEpisodeWatched =
    (entry?.progress ?? 0) >= activeEpisode ||
    Boolean(entry?.watchedEpisodes.includes(activeEpisode));

  const handleSelectProvider = useCallback(
    (providerId: string) => {
      setActiveProvider(providerId);
      setServerSelection(null);
      setCustomQuery(null);
      setMediaPlaybackPref(media.key, { provider: providerId });
    },
    [media.key, setMediaPlaybackPref],
  );

  const handleTryAlternateProvider = useCallback((providerId: string) => {
    setActiveProvider(providerId);
    setServerSelection(null);
    setCustomQuery(null);
  }, []);

  const handleSelectLanguage = useCallback(
    (language: ExternalSourceLanguage) => {
      setPreferredLanguage(language);
      setMediaPlaybackPref(media.key, { language });
    },
    [media.key, setMediaPlaybackPref],
  );

  const handleRetry = useCallback(() => {
    if (searchQuery.isError) {
      void searchQuery.refetch();
      return;
    }
    void sourcesQuery.refetch();
  }, [searchQuery, sourcesQuery]);

  const isLoadingPlayer =
    searchQuery.isLoading || (Boolean(resolvedSlug) && sourcesQuery.isLoading);
  const playerError = searchQuery.error ?? sourcesQuery.error;
  const errorDetails = playerError ? describeExternalPlayerError(playerError, mode) : null;
  const presets = getExternalSourcePresets();
  const canSwitchToCloud = shouldOfferCloudFallback(playerError, mode, Boolean(presets.cloud));

  const handleSwitchToCloudMode = useCallback(() => {
    if (!setMode('cloud')) {
      return;
    }
    setActiveProvider((prev) => resolveCloudFallbackProvider(prev, availableProviders));
    setServerSelection(null);
    setCustomQuery(null);
  }, [availableProviders, setMode]);

  return (
    <m.div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="episode-player-title"
      tabIndex={-1}
      initial={{ opacity: 0, scale: 0.98, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, y: 8 }}
      transition={{ duration: MOTION_DURATION.fast, ease: easeOutCurve }}
      onClick={(event) => event.stopPropagation()}
      className="flex max-h-[92vh] w-full max-w-4xl flex-col gap-4 overflow-y-auto rounded-3xl border border-line bg-surface p-4 shadow-elevated sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            {seriesTitle}
          </p>
          <h2 id="episode-player-title" className="text-lg font-bold text-ink">
            Episodio {activeEpisode}
          </h2>
        </div>

        <button
          type="button"
          aria-label="Cerrar reproductor"
          onClick={onClose}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-elevated text-ink-secondary hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {isLoadingPlayer ? (
        <div aria-label="Cargando reproductor" className="space-y-3">
          <Skeleton rounded="xl" className="aspect-video w-full" />
          {mode === 'cloud' ? (
            <p className="text-xs font-medium text-accent">
              Conectando / despertando servidor en la nube...
            </p>
          ) : (
            <Skeleton className="h-4 w-44" />
          )}
        </div>
      ) : errorDetails ? (
        <section
          role="alert"
          className="flex aspect-video w-full flex-col items-center justify-center rounded-2xl border border-danger/35 bg-elevated px-6 text-center"
        >
          <AlertTriangle className="mb-3 size-7 text-danger" aria-hidden="true" />
          <h3 className="text-base font-bold text-ink">{errorDetails.title}</h3>
          <p className="mt-1 max-w-md text-xs text-ink-secondary sm:text-sm">
            {errorDetails.description}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button
              size="sm"
              variant="primary"
              leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
              onClick={handleRetry}
            >
              Reintentar
            </Button>
            {canSwitchToCloud ? (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Cloud className="size-3.5" aria-hidden="true" />}
                onClick={handleSwitchToCloudMode}
              >
                Cambiar a Modo Nube
              </Button>
            ) : null}
            {alternateProvider ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleTryAlternateProvider(alternateProvider.id)}
              >
                Probar en {alternateProvider.name}
              </Button>
            ) : null}
          </div>
        </section>
      ) : !resolvedSlug ? (
        <EmptyState
          icon={<Tv className="size-6" aria-hidden="true" />}
          title="No encontramos una coincidencia automática"
          description="Puedes buscar manualmente la serie en este proveedor o cambiar a otro proveedor."
          actionLabel="Buscar serie manualmente"
          onAction={() => setIsMatchPickerOpen(true)}
          extra={
            alternateProvider ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleTryAlternateProvider(alternateProvider.id)}
              >
                Probar en {alternateProvider.name}
              </Button>
            ) : undefined
          }
        />
      ) : activeSource ? (
        <ExternalVideoSurface
          key={`${activeSourceKey}:${manualRetryNonce}`}
          source={activeSource}
          title={`${seriesTitle} — Episodio ${activeEpisode}`}
          embedSandboxEnabled={activeEmbedSandboxEnabled}
          nextFallbackSource={nextFallbackSource}
          onTryNextSource={handleTryNextSource}
          alternateProvider={alternateProvider}
          onTryAlternateProvider={handleTryAlternateProvider}
          onPlaybackFatalError={handlePlaybackFatalError}
        />
      ) : (
        <EmptyState
          icon={<Tv className="size-6" aria-hidden="true" />}
          title={
            episodesQuery.isSuccess && episodesQuery.data.episodes.length === 0
              ? 'Sin episodios disponibles en este proveedor'
              : 'Sin fuentes disponibles para este episodio'
          }
          description="Prueba cambiar al otro proveedor o seleccionar otra coincidencia."
          actionLabel={alternateProvider ? `Probar en ${alternateProvider.name}` : undefined}
          onAction={
            alternateProvider ? () => handleTryAlternateProvider(alternateProvider.id) : undefined
          }
        />
      )}

      {isMatchPickerOpen ? (
        <ExternalMatchPicker
          key={`${activeProvider}:${effectiveQuery}`}
          currentQuery={effectiveQuery}
          results={searchResults}
          activeSlug={resolvedSlug}
          hasOverride={Boolean(currentOverrideSlug)}
          isLoading={searchQuery.isFetching}
          onSearchSubmit={(query) => setCustomQuery(query)}
          onSelectSlug={(slug) => {
            setSlugOverride(media.key, activeProvider, slug);
            setServerSelection(null);
            setIsMatchPickerOpen(false);
          }}
          onClearOverride={() => {
            clearSlugOverride(media.key, activeProvider);
            setServerSelection(null);
          }}
        />
      ) : null}

      <EpisodePlayerToolbar
        providers={availableProviders}
        activeProvider={activeProvider}
        onSelectProvider={handleSelectProvider}
        availableLanguages={availableLanguages}
        effectiveLanguage={effectiveLanguage}
        onSelectLanguage={handleSelectLanguage}
        filteredSources={filteredSources}
        activeSourceKey={activeSourceKey}
        activeSourceKind={activeSource?.kind ?? null}
        activeServerName={activeSource?.server ?? null}
        onSelectSourceKey={handleSelectServerKey}
        embedSandboxEnabled={activeEmbedSandboxEnabled}
        onToggleEmbedSandbox={handleToggleEmbedSandbox}
        activeEpisode={activeEpisode}
        prevEpisode={prevEpisode}
        nextEpisode={nextEpisode}
        episodeBounds={episodeBounds}
        onSelectEpisode={(nextEp) => {
          setActiveEpisode(nextEp);
          setServerSelection(null);
        }}
        isWatched={isEpisodeWatched}
        onMarkWatched={onMarkEpisodeWatched}
        isMatchPickerOpen={isMatchPickerOpen}
        onToggleMatchPicker={() => setIsMatchPickerOpen((prev) => !prev)}
        linkedTitle={matchedItem?.title ?? currentOverrideSlug}
      />
    </m.div>
  );
}

export function EpisodePlayerModal({ isOpen, ...props }: EpisodePlayerModalProps) {
  return (
    <AnimatePresence>
      {isOpen ? (
        <m.div
          key="episode-player-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.fast, ease: easeOutCurve }}
          onClick={props.onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-overlay/85 p-3 backdrop-blur-md sm:p-6"
        >
          <EpisodePlayerDialog key={`${props.media.key}:${props.initialEpisode}`} {...props} />
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
