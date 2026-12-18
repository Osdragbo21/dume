import { AlertTriangle, BookOpen, CheckCircle2, Link2, RefreshCw } from 'lucide-react';
import { type FormEvent, Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useExternalMangaChapters, useExternalMangaSearch } from '@/hooks/useExternalManga';
import { cn } from '@/lib/cn';
import {
  buildMangaSearchQueryCandidates,
  selectBestExternalMangaMatch,
} from '@/services/api/externalSources/mangaMatcher';
import { useExternalSourceStore } from '@/stores/useExternalSourceStore';
import type { ExternalMangaChapterItem, ExternalMangaSearchItem } from '@/types/externalSource';
import type { LibraryEntry } from '@/types/library';
import type { MediaItem } from '@/types/media';
import { MangaMatchPicker } from './MangaMatchPicker';
import {
  buildChapterBlocks,
  findChapterIndexByNumber,
  formatMangaLangLabel,
  getProviderSupportedLanguages,
  isChapterMarkedRead,
  resolveInitialMangaLang,
  resolveInitialMangaProvider,
  resolveNextAlternateMangaProvider,
} from './mangaReaderHelpers';

const LazyMangaReaderModal = lazy(() => import('./MangaReaderModal'));

export interface MediaChaptersTabProps {
  media: MediaItem;
  seriesTitle: string;
  entry: LibraryEntry | undefined;
  onMarkChapterRead: (chapterNumber: number) => void;
}

const CHAPTERS_PER_BLOCK = 50;

export function MediaChaptersTab({
  media,
  seriesTitle,
  entry,
  onMarkChapterRead,
}: MediaChaptersTabProps) {
  const mode = useExternalSourceStore((state) => state.mode);
  const baseUrl = useExternalSourceStore((state) => state.baseUrl);
  const availableMangaProviders = useExternalSourceStore((state) => state.availableMangaProviders);
  const preferredMangaProvider = useExternalSourceStore((state) => state.preferredMangaProvider);
  const savedMangaPref = useExternalSourceStore((state) => state.mangaPrefsByMedia[media.key]);
  const setMangaMediaPref = useExternalSourceStore((state) => state.setMangaMediaPref);
  const setMangaLinkedOverride = useExternalSourceStore((state) => state.setMangaLinkedOverride);
  const clearMangaLinkedOverride = useExternalSourceStore(
    (state) => state.clearMangaLinkedOverride,
  );

  const [activeProvider, setActiveProvider] = useState(() =>
    resolveInitialMangaProvider({
      savedProvider: savedMangaPref?.provider,
      preferredProvider: preferredMangaProvider,
      availableMangaProviders,
    }),
  );

  const activeProviderInfo = useMemo(
    () =>
      availableMangaProviders.find(
        (p) => p.id.trim().toLowerCase() === activeProvider.trim().toLowerCase(),
      ),
    [availableMangaProviders, activeProvider],
  );

  const supportedLangs = useMemo(
    () => getProviderSupportedLanguages(activeProviderInfo),
    [activeProviderInfo],
  );

  const [langOverride, setLangOverride] = useState<{ provider: string; lang: string } | null>(null);
  const activeLang = useMemo(() => {
    const requested =
      langOverride?.provider === activeProvider ? langOverride.lang : savedMangaPref?.lang;
    return resolveInitialMangaLang(requested, supportedLangs);
  }, [langOverride, activeProvider, savedMangaPref?.lang, supportedLangs]);

  const [customQuery, setCustomQuery] = useState<{ provider: string; query: string } | null>(null);
  const [isMatchPickerOpen, setIsMatchPickerOpen] = useState(false);
  const [blockIndex, setBlockIndex] = useState(0);
  const [jumpInput, setJumpInput] = useState('');
  const [readerChapter, setReaderChapter] = useState<ExternalMangaChapterItem | null>(null);

  const defaultQuery = useMemo(
    () => buildMangaSearchQueryCandidates(media)[0] ?? seriesTitle,
    [media, seriesTitle],
  );
  const effectiveQuery =
    customQuery?.provider === activeProvider ? customQuery.query : defaultQuery;

  const normalizedProviderKey = activeProvider.trim().toLowerCase();
  const currentLinked = savedMangaPref?.linkedByProvider?.[normalizedProviderKey] ?? null;

  const searchQuery = useExternalMangaSearch({
    baseUrl,
    mode,
    provider: activeProvider,
    query: effectiveQuery,
    enabled: Boolean(baseUrl) && (!currentLinked || isMatchPickerOpen),
  });

  const searchResults = useMemo(() => searchQuery.data?.results ?? [], [searchQuery.data?.results]);
  const matchedItem = useMemo(
    () => selectBestExternalMangaMatch(media, searchResults, currentLinked?.slug ?? null),
    [media, searchResults, currentLinked?.slug],
  );
  const resolvedSlug = currentLinked?.slug ?? matchedItem?.slug ?? null;
  const resolvedTitle = currentLinked?.title ?? matchedItem?.title ?? null;

  const chaptersQuery = useExternalMangaChapters({
    baseUrl,
    mode,
    provider: activeProvider,
    slug: resolvedSlug,
    lang: activeLang,
    enabled: Boolean(baseUrl && resolvedSlug),
  });

  const chapters = useMemo(
    () => chaptersQuery.data?.chapters ?? [],
    [chaptersQuery.data?.chapters],
  );
  const blocks = useMemo(() => buildChapterBlocks(chapters, CHAPTERS_PER_BLOCK), [chapters]);
  const safeBlockIndex = blocks.length > 0 ? Math.min(blockIndex, blocks.length - 1) : 0;
  const activeBlock = blocks[safeBlockIndex] ?? null;
  const visibleChapters = useMemo(
    () => (activeBlock ? chapters.slice(activeBlock.startIndex, activeBlock.endIndex + 1) : []),
    [activeBlock, chapters],
  );

  const alternateProvider = useMemo(
    () => resolveNextAlternateMangaProvider(activeProvider, availableMangaProviders),
    [activeProvider, availableMangaProviders],
  );

  const handleSelectProvider = useCallback(
    (providerId: string, persist = true) => {
      setActiveProvider(providerId);
      setLangOverride(null);
      setBlockIndex(0);
      setIsMatchPickerOpen(false);
      if (persist) {
        setMangaMediaPref(media.key, { provider: providerId });
      }
    },
    [media.key, setMangaMediaPref],
  );

  const handleSelectLang = useCallback(
    (nextLang: string, persist = true) => {
      setLangOverride({ provider: activeProvider, lang: nextLang });
      setBlockIndex(0);
      if (persist) {
        setMangaMediaPref(media.key, { lang: nextLang });
      }
    },
    [activeProvider, media.key, setMangaMediaPref],
  );

  const handleSelectManualMatch = useCallback(
    (item: ExternalMangaSearchItem) => {
      setMangaLinkedOverride(media.key, activeProvider, {
        slug: item.slug,
        title: item.title,
      });
      setBlockIndex(0);
      setIsMatchPickerOpen(false);
    },
    [media.key, activeProvider, setMangaLinkedOverride],
  );

  const handleJumpSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number.parseFloat(jumpInput.trim());
    const idx = findChapterIndexByNumber(chapters, parsed);
    if (idx < 0) {
      return;
    }
    setBlockIndex(Math.floor(idx / CHAPTERS_PER_BLOCK));
    setJumpInput('');
    setReaderChapter(chapters[idx] ?? null);
  };

  const userProgress = entry?.progress ?? 0;
  const isSpanishLang = activeLang === 'es-la' || activeLang === 'es';
  const canTryEnglish = supportedLangs.includes('en') && activeLang !== 'en';
  const isLoadingList =
    (!currentLinked && searchQuery.isLoading) || (Boolean(resolvedSlug) && chaptersQuery.isLoading);
  const queryError = searchQuery.error ?? chaptersQuery.error;

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-line bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Proveedor de manga"
          >
            {availableMangaProviders.map((provider) => {
              const selected = provider.id.trim().toLowerCase() === normalizedProviderKey;
              return (
                <Button
                  key={provider.id}
                  size="sm"
                  variant={selected ? 'primary' : 'secondary'}
                  aria-pressed={selected}
                  onClick={() => handleSelectProvider(provider.id)}
                >
                  {provider.name}
                </Button>
              );
            })}
          </div>

          <Button
            size="sm"
            variant="ghost"
            aria-expanded={isMatchPickerOpen}
            leftIcon={<Link2 className="size-3.5" aria-hidden="true" />}
            onClick={() => setIsMatchPickerOpen((prev) => !prev)}
          >
            Cambiar manga vinculado
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Idioma de capítulos"
          >
            {supportedLangs.map((lang) => (
              <Button
                key={lang}
                size="sm"
                variant={activeLang === lang ? 'primary' : 'secondary'}
                aria-pressed={activeLang === lang}
                onClick={() => handleSelectLang(lang)}
              >
                {formatMangaLangLabel(lang)}
              </Button>
            ))}
          </div>

          {resolvedTitle ? (
            <p className="text-xs text-ink-muted">
              Vinculado: <span className="font-medium text-ink-secondary">{resolvedTitle}</span>
            </p>
          ) : null}
        </div>

        {chapters.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {blocks.map((block) => (
                <Button
                  key={block.index}
                  size="sm"
                  variant={safeBlockIndex === block.index ? 'primary' : 'ghost'}
                  onClick={() => setBlockIndex(block.index)}
                >
                  {block.label}
                </Button>
              ))}
            </div>

            <form onSubmit={handleJumpSubmit} className="inline-flex items-center gap-1">
              <input
                type="number"
                step="any"
                min={0}
                value={jumpInput}
                onChange={(event) => setJumpInput(event.target.value)}
                aria-label="Ir al cap. #"
                placeholder="Ir al cap. #"
                className="h-9 w-24 rounded-lg border border-line bg-elevated px-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none tabular-nums"
              />
              <Button type="submit" size="sm" variant="secondary">
                Ir
              </Button>
            </form>
          </div>
        ) : null}
      </section>

      {isMatchPickerOpen ? (
        <MangaMatchPicker
          key={`${activeProvider}:${effectiveQuery}`}
          providerName={activeProviderInfo?.name ?? activeProvider}
          currentQuery={effectiveQuery}
          results={searchResults}
          activeSlug={resolvedSlug}
          hasOverride={Boolean(currentLinked)}
          isLoading={searchQuery.isFetching}
          onSearchSubmit={(query) => setCustomQuery({ provider: activeProvider, query })}
          onSelectItem={handleSelectManualMatch}
          onClearOverride={() => {
            clearMangaLinkedOverride(media.key, activeProvider);
            setIsMatchPickerOpen(false);
          }}
        />
      ) : null}

      {isLoadingList ? (
        <div aria-label="Cargando capítulos" className="space-y-2.5">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full" />
          ))}
        </div>
      ) : queryError ? (
        <section
          role="alert"
          className="flex flex-col items-center gap-3 rounded-2xl border border-danger/35 bg-surface px-6 py-10 text-center"
        >
          <AlertTriangle className="size-6 text-danger" aria-hidden="true" />
          <p className="text-sm font-semibold text-ink">No se pudieron cargar los capítulos</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              size="sm"
              variant="primary"
              leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
              onClick={() =>
                void (searchQuery.isError ? searchQuery.refetch() : chaptersQuery.refetch())
              }
            >
              Reintentar
            </Button>
            {alternateProvider ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleSelectProvider(alternateProvider.id, false)}
              >
                Probar en {alternateProvider.name}
              </Button>
            ) : null}
          </div>
        </section>
      ) : !resolvedSlug ? (
        <EmptyState
          icon={<BookOpen className="size-6" aria-hidden="true" />}
          title="No encontramos una coincidencia automática"
          description="Busca y vincula el manga manualmente o prueba en otro proveedor."
          actionLabel="Buscar manga manualmente"
          onAction={() => setIsMatchPickerOpen(true)}
          extra={
            alternateProvider ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleSelectProvider(alternateProvider.id, false)}
              >
                Probar en {alternateProvider.name}
              </Button>
            ) : undefined
          }
        />
      ) : chaptersQuery.isSuccess && chapters.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-6" aria-hidden="true" />}
          title={`Sin capítulos en ${formatMangaLangLabel(activeLang)}`}
          description={
            isSpanishLang
              ? 'Algunas obras licenciadas no tienen capítulos en español en este proveedor.'
              : 'No se encontraron capítulos disponibles para este idioma.'
          }
          actionLabel={alternateProvider ? `Probar en ${alternateProvider.name}` : undefined}
          onAction={
            alternateProvider ? () => handleSelectProvider(alternateProvider.id, false) : undefined
          }
          extra={
            canTryEnglish ? (
              <Button size="sm" variant="secondary" onClick={() => handleSelectLang('en', false)}>
                Probar en inglés (en)
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="space-y-2">
          {visibleChapters.map((chapter) => {
            const isRead = isChapterMarkedRead(chapter.number, userProgress);
            return (
              <li
                key={chapter.id}
                className={cn(
                  'flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors',
                  isRead ? 'border-jade/30 bg-jade-soft/20' : 'border-line bg-surface',
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-ink">
                      Capítulo {chapter.label}
                      {chapter.title ? (
                        <span className="font-normal text-ink-secondary"> — {chapter.title}</span>
                      ) : null}
                    </p>
                    {isRead ? <Badge variant="jade">Leído</Badge> : null}
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {formatMangaLangLabel(chapter.lang)}
                    {chapter.pages ? ` · ${chapter.pages} págs.` : ''}
                    {chapter.scanlator ? ` · ${chapter.scanlator}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<BookOpen className="size-3.5" aria-hidden="true" />}
                    onClick={() => setReaderChapter(chapter)}
                  >
                    Leer
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Marcar capítulo ${chapter.label} como leído`}
                    onClick={() => onMarkChapterRead(chapter.number)}
                  >
                    <CheckCircle2
                      className={cn('size-4', isRead ? 'text-jade' : 'text-ink-muted')}
                      aria-hidden="true"
                    />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {readerChapter ? (
        <Suspense fallback={null}>
          <LazyMangaReaderModal
            isOpen={true}
            media={media}
            seriesTitle={seriesTitle}
            initialChapterId={readerChapter.id}
            initialChapterNumber={readerChapter.number}
            initialProvider={activeProvider}
            initialLang={activeLang}
            initialChapters={chapters}
            entry={entry}
            onClose={() => setReaderChapter(null)}
            onMarkChapterRead={onMarkChapterRead}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
