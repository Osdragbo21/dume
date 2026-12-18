import { AnimatePresence, m } from 'framer-motion';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  useExternalMangaChapters,
  useExternalMangaPages,
  useExternalMangaSearch,
} from '@/hooks/useExternalManga';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { MOTION_DURATION, easeOutCurve } from '@/lib/motion';
import { buildMangaImageProxyUrl } from '@/services/api/externalSources/mangaClient';
import {
  buildMangaSearchQueryCandidates,
  selectBestExternalMangaMatch,
} from '@/services/api/externalSources/mangaMatcher';
import { useExternalSourceStore } from '@/stores/useExternalSourceStore';
import type { ExternalMangaChapterItem } from '@/types/externalSource';
import type { LibraryEntry } from '@/types/library';
import type { MediaItem } from '@/types/media';
import { MangaReaderPageImage } from './MangaReaderPageImage';
import { MangaReaderToolbar } from './MangaReaderToolbar';
import {
  computeChapterNeighbors,
  findChapterIndexByNumber,
  getProviderSupportedLanguages,
  isChapterMarkedRead,
  resolveInitialMangaLang,
  resolveInitialMangaProvider,
} from './mangaReaderHelpers';

export interface MangaReaderModalProps {
  isOpen: boolean;
  media: MediaItem;
  seriesTitle: string;
  initialChapterId?: string | null;
  initialChapterNumber?: number | null;
  initialProvider?: string;
  initialLang?: string;
  initialChapters?: readonly ExternalMangaChapterItem[];
  entry?: LibraryEntry;
  onClose: () => void;
  onMarkChapterRead: (chapterNumber: number) => void;
}

type MangaReaderDialogProps = Omit<MangaReaderModalProps, 'isOpen'>;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName.toLowerCase();
  return (
    tagName === 'input' ||
    tagName === 'select' ||
    tagName === 'textarea' ||
    target.isContentEditable
  );
}

function MangaReaderDialog({
  media,
  seriesTitle,
  initialChapterId = null,
  initialChapterNumber = null,
  initialProvider,
  initialLang,
  initialChapters,
  entry,
  onClose,
  onMarkChapterRead,
}: MangaReaderDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const mode = useExternalSourceStore((state) => state.mode);
  const baseUrl = useExternalSourceStore((state) => state.baseUrl);
  const availableMangaProviders = useExternalSourceStore((state) => state.availableMangaProviders);
  const preferredMangaProvider = useExternalSourceStore((state) => state.preferredMangaProvider);
  const mangaReadingMode = useExternalSourceStore((state) => state.mangaReadingMode);
  const mangaFitMode = useExternalSourceStore((state) => state.mangaFitMode);
  const savedMangaPref = useExternalSourceStore((state) => state.mangaPrefsByMedia[media.key]);
  const setMangaReadingMode = useExternalSourceStore((state) => state.setMangaReadingMode);
  const setMangaFitMode = useExternalSourceStore((state) => state.setMangaFitMode);

  useFocusTrap(dialogRef, true);

  const activeProvider = useMemo(
    () =>
      resolveInitialMangaProvider({
        savedProvider: initialProvider ?? savedMangaPref?.provider,
        preferredProvider: preferredMangaProvider,
        availableMangaProviders,
      }),
    [initialProvider, savedMangaPref?.provider, preferredMangaProvider, availableMangaProviders],
  );

  const providerInfo = useMemo(
    () =>
      availableMangaProviders.find(
        (p) => p.id.trim().toLowerCase() === activeProvider.trim().toLowerCase(),
      ),
    [availableMangaProviders, activeProvider],
  );

  const supportedLangs = useMemo(() => getProviderSupportedLanguages(providerInfo), [providerInfo]);
  const activeLang = useMemo(
    () => resolveInitialMangaLang(initialLang ?? savedMangaPref?.lang, supportedLangs),
    [initialLang, savedMangaPref?.lang, supportedLangs],
  );

  const hasInitialChapters = Boolean(initialChapters && initialChapters.length > 0);
  const linkedOverride = savedMangaPref?.linkedByProvider?.[activeProvider.trim().toLowerCase()];
  const defaultQuery = useMemo(
    () => buildMangaSearchQueryCandidates(media)[0] ?? seriesTitle,
    [media, seriesTitle],
  );

  const searchQuery = useExternalMangaSearch({
    baseUrl,
    mode,
    provider: activeProvider,
    query: defaultQuery,
    enabled: !hasInitialChapters && !linkedOverride?.slug && Boolean(baseUrl),
  });

  const matchedItem = useMemo(
    () =>
      selectBestExternalMangaMatch(
        media,
        searchQuery.data?.results ?? [],
        linkedOverride?.slug ?? null,
      ),
    [media, searchQuery.data?.results, linkedOverride?.slug],
  );

  const resolvedSlug = linkedOverride?.slug ?? matchedItem?.slug ?? null;

  const chaptersQuery = useExternalMangaChapters({
    baseUrl,
    mode,
    provider: activeProvider,
    slug: resolvedSlug,
    lang: activeLang,
    enabled: !hasInitialChapters && Boolean(baseUrl && resolvedSlug),
  });

  const chapters = useMemo<readonly ExternalMangaChapterItem[]>(
    () => (hasInitialChapters ? (initialChapters ?? []) : (chaptersQuery.data?.chapters ?? [])),
    [hasInitialChapters, initialChapters, chaptersQuery.data?.chapters],
  );

  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(initialChapterId);

  const activeChapter = useMemo<ExternalMangaChapterItem | null>(() => {
    if (chapters.length === 0) {
      return null;
    }
    if (selectedChapterId) {
      const matched = chapters.find((chapter) => chapter.id === selectedChapterId);
      if (matched) {
        return matched;
      }
    }
    if (initialChapterNumber !== null && Number.isFinite(initialChapterNumber)) {
      const idx = findChapterIndexByNumber(chapters, initialChapterNumber);
      if (idx >= 0) {
        return chapters[idx] ?? null;
      }
    }
    return chapters[0] ?? null;
  }, [chapters, selectedChapterId, initialChapterNumber]);

  const activeChapterId = activeChapter?.id ?? null;

  const { prevChapter, nextChapter } = useMemo(
    () => computeChapterNeighbors(chapters, activeChapterId),
    [chapters, activeChapterId],
  );

  const pagesQuery = useExternalMangaPages({
    baseUrl,
    mode,
    provider: activeProvider,
    chapterId: activeChapterId,
    enabled: Boolean(baseUrl && activeChapterId),
  });

  const pages = useMemo(() => pagesQuery.data?.pages ?? [], [pagesQuery.data?.pages]);

  const [pageState, setPageState] = useState<{ chapterId: string | null; index: number }>({
    chapterId: activeChapterId,
    index: 0,
  });
  const currentPageIndex =
    pageState.chapterId === activeChapterId
      ? Math.min(Math.max(0, pageState.index), Math.max(0, pages.length - 1))
      : 0;

  useEffect(() => {
    if (scrollContainerRef.current && typeof scrollContainerRef.current.scrollTo === 'function') {
      scrollContainerRef.current.scrollTo({ top: 0 });
    }
  }, [activeChapterId]);

  // Preload the next 2 pages discretely in single-page mode.
  useEffect(() => {
    if (mangaReadingMode !== 'single' || pages.length === 0 || typeof Image === 'undefined') {
      return;
    }
    const nextPages = pages.slice(currentPageIndex + 1, currentPageIndex + 3);
    for (const nextPage of nextPages) {
      const src = nextPage.requiresProxy
        ? (buildMangaImageProxyUrl(baseUrl, nextPage.url, activeProvider) ?? nextPage.url)
        : nextPage.url;
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = src;
    }
  }, [mangaReadingMode, pages, currentPageIndex, baseUrl, activeProvider]);

  const handleSelectChapter = useCallback((chapter: ExternalMangaChapterItem) => {
    setSelectedChapterId(chapter.id);
    setPageState({ chapterId: chapter.id, index: 0 });
    if (scrollContainerRef.current && typeof scrollContainerRef.current.scrollTo === 'function') {
      scrollContainerRef.current.scrollTo({ top: 0 });
    }
  }, []);

  const handleToggleReadingMode = useCallback(() => {
    setMangaReadingMode(mangaReadingMode === 'cascade' ? 'single' : 'cascade');
  }, [mangaReadingMode, setMangaReadingMode]);

  const handleToggleFitMode = useCallback(() => {
    setMangaFitMode(mangaFitMode === 'width' ? 'contain' : 'width');
  }, [mangaFitMode, setMangaFitMode]);

  const handleStepPage = useCallback(
    (direction: 'prev' | 'next') => {
      if (pages.length === 0) {
        return;
      }
      if (direction === 'prev') {
        if (currentPageIndex > 0) {
          setPageState({ chapterId: activeChapterId, index: currentPageIndex - 1 });
        } else if (prevChapter) {
          handleSelectChapter(prevChapter);
        }
        return;
      }
      if (currentPageIndex < pages.length - 1) {
        setPageState({ chapterId: activeChapterId, index: currentPageIndex + 1 });
      } else if (nextChapter) {
        handleSelectChapter(nextChapter);
      }
    },
    [
      pages.length,
      currentPageIndex,
      activeChapterId,
      prevChapter,
      nextChapter,
      handleSelectChapter,
    ],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (isEditableElement(event.target)) {
        return;
      }
      if (event.key === 'm' || event.key === 'M') {
        event.preventDefault();
        handleToggleReadingMode();
        return;
      }
      if (mangaReadingMode === 'single') {
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          handleStepPage('next');
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          handleStepPage('prev');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, handleToggleReadingMode, handleStepPage, mangaReadingMode]);

  const isCurrentRead = activeChapter
    ? isChapterMarkedRead(activeChapter.number, entry?.progress ?? 0)
    : false;
  const isResolvingChapters =
    !hasInitialChapters &&
    (searchQuery.isLoading || (Boolean(resolvedSlug) && chaptersQuery.isLoading));
  const chaptersError = !hasInitialChapters ? (searchQuery.error ?? chaptersQuery.error) : null;
  const activePage = pages[currentPageIndex] ?? null;

  return (
    <m.div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Lector de manga: ${seriesTitle}`}
      tabIndex={-1}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: MOTION_DURATION.fast, ease: easeOutCurve }}
      className="fixed inset-0 z-50 flex flex-col bg-canvas"
    >
      <MangaReaderToolbar
        seriesTitle={seriesTitle}
        chapters={chapters}
        activeChapter={activeChapter}
        prevChapter={prevChapter}
        nextChapter={nextChapter}
        readingMode={mangaReadingMode}
        fitMode={mangaFitMode}
        isCurrentRead={isCurrentRead}
        onSelectChapter={handleSelectChapter}
        onToggleReadingMode={handleToggleReadingMode}
        onToggleFitMode={handleToggleFitMode}
        onMarkRead={() => {
          if (activeChapter) {
            onMarkChapterRead(activeChapter.number);
          }
        }}
        onClose={onClose}
      />

      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-2 py-4 sm:px-4">
        {isResolvingChapters || pagesQuery.isLoading ? (
          <div aria-label="Cargando páginas del capítulo" className="mx-auto max-w-3xl space-y-3">
            <Skeleton rounded="xl" className="h-[60vh] w-full" />
            <Skeleton className="mx-auto h-4 w-48" />
          </div>
        ) : chaptersError || pagesQuery.isError ? (
          <div className="mx-auto max-w-md py-12 text-center" role="alert">
            <AlertTriangle className="mx-auto mb-3 size-7 text-danger" aria-hidden="true" />
            <p className="text-sm font-semibold text-ink">No se pudieron cargar las páginas</p>
            <p className="mt-1 text-xs text-ink-secondary">
              Verifica que el microservicio esté disponible e intenta nuevamente.
            </p>
            <div className="mt-4">
              <Button
                size="sm"
                variant="primary"
                leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
                onClick={() => {
                  if (chaptersError) {
                    void (searchQuery.isError ? searchQuery.refetch() : chaptersQuery.refetch());
                  } else {
                    void pagesQuery.refetch();
                  }
                }}
              >
                Reintentar
              </Button>
            </div>
          </div>
        ) : !activeChapter ? (
          <div className="mx-auto max-w-lg py-12">
            <EmptyState
              icon={<BookOpen className="size-6" aria-hidden="true" />}
              title="No encontramos capítulos disponibles"
              description="Prueba vincular otro resultado o cambiar de proveedor/idioma desde la pestaña Capítulos."
              actionLabel="Cerrar lector"
              onAction={onClose}
            />
          </div>
        ) : pages.length === 0 ? (
          <div className="mx-auto max-w-lg py-12">
            <EmptyState
              icon={<BookOpen className="size-6" aria-hidden="true" />}
              title={`Sin páginas disponibles para Cap. ${activeChapter.label}`}
              description="Este capítulo aún no devolvió imágenes desde el proveedor."
              actionLabel={nextChapter ? `Ir a Cap. ${nextChapter.label}` : 'Cerrar lector'}
              onAction={() => {
                if (nextChapter) {
                  handleSelectChapter(nextChapter);
                } else {
                  onClose();
                }
              }}
            />
          </div>
        ) : mangaReadingMode === 'cascade' ? (
          <div className="mx-auto flex flex-col items-center gap-2 pb-10">
            {pages.map((page, idx) => (
              <MangaReaderPageImage
                key={`${page.index}:${page.url}`}
                page={page}
                baseUrl={baseUrl}
                provider={activeProvider}
                fitMode={mangaFitMode}
                readingMode="cascade"
                pageLabel={`Página ${idx + 1} de ${pages.length}`}
              />
            ))}

            <section className="mt-6 flex w-full max-w-xl flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-6 py-6 text-center shadow-card">
              <p className="text-xs font-semibold uppercase tracking-wide text-gold">
                Fin del capítulo {activeChapter.label}
              </p>
              <div className="flex flex-wrap justify-center gap-2.5">
                <Button
                  size="sm"
                  variant={isCurrentRead ? 'secondary' : 'primary'}
                  leftIcon={<CheckCircle2 className="size-3.5" aria-hidden="true" />}
                  onClick={() => onMarkChapterRead(activeChapter.number)}
                >
                  {isCurrentRead
                    ? `Cap. ${activeChapter.label} leído`
                    : `Marcar Cap. ${activeChapter.label} como leído`}
                </Button>

                {nextChapter ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    rightIcon={<ChevronRight className="size-4" aria-hidden="true" />}
                    onClick={() => handleSelectChapter(nextChapter)}
                  >
                    Siguiente capítulo
                  </Button>
                ) : null}
              </div>
            </section>
          </div>
        ) : activePage ? (
          <div className="flex flex-col items-center gap-4 pb-6">
            <MangaReaderPageImage
              key={`${activePage.index}:${activePage.url}`}
              page={activePage}
              baseUrl={baseUrl}
              provider={activeProvider}
              fitMode={mangaFitMode}
              readingMode="single"
              pageLabel={`Página ${currentPageIndex + 1} de ${pages.length}`}
              onImageClick={handleStepPage}
            />

            <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2 shadow-card">
              <Button
                size="sm"
                variant="secondary"
                disabled={currentPageIndex === 0 && !prevChapter}
                leftIcon={<ChevronLeft className="size-4" aria-hidden="true" />}
                onClick={() => handleStepPage('prev')}
              >
                Anterior
              </Button>
              <span className="text-xs font-semibold tabular-nums text-ink">
                Página {currentPageIndex + 1} / {pages.length}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={currentPageIndex >= pages.length - 1 && !nextChapter}
                rightIcon={<ChevronRight className="size-4" aria-hidden="true" />}
                onClick={() => handleStepPage('next')}
              >
                Siguiente
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </m.div>
  );
}

export function MangaReaderModal({ isOpen, ...props }: MangaReaderModalProps) {
  return <AnimatePresence>{isOpen ? <MangaReaderDialog {...props} /> : null}</AnimatePresence>;
}

export default MangaReaderModal;
