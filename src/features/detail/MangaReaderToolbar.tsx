import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Maximize2,
  Minimize2,
  Rows3,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type {
  ExternalMangaChapterItem,
  MangaFitMode,
  MangaReadingMode,
} from '@/types/externalSource';

export interface MangaReaderToolbarProps {
  seriesTitle: string;
  chapters: readonly ExternalMangaChapterItem[];
  activeChapter: ExternalMangaChapterItem | null;
  prevChapter: ExternalMangaChapterItem | null;
  nextChapter: ExternalMangaChapterItem | null;
  readingMode: MangaReadingMode;
  fitMode: MangaFitMode;
  isCurrentRead: boolean;
  onSelectChapter: (chapter: ExternalMangaChapterItem) => void;
  onToggleReadingMode: () => void;
  onToggleFitMode: () => void;
  onMarkRead: () => void;
  onClose: () => void;
}

export function MangaReaderToolbar({
  seriesTitle,
  chapters,
  activeChapter,
  prevChapter,
  nextChapter,
  readingMode,
  fitMode,
  isCurrentRead,
  onSelectChapter,
  onToggleReadingMode,
  onToggleFitMode,
  onMarkRead,
  onClose,
}: MangaReaderToolbarProps) {
  const chapterLabel = activeChapter?.label ?? '—';

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/95 px-3 py-2.5 backdrop-blur-md sm:px-5">
      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-gold">
            {seriesTitle}
          </p>
          <p className="truncate text-sm font-bold text-ink">
            {activeChapter ? `Capítulo ${activeChapter.label}` : 'Lector de manga'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {chapters.length > 0 ? (
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="secondary"
              disabled={!prevChapter}
              aria-label="Capítulo anterior"
              onClick={() => {
                if (prevChapter) {
                  onSelectChapter(prevChapter);
                }
              }}
              className="px-2"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>

            <select
              aria-label="Seleccionar capítulo"
              value={activeChapter?.id ?? ''}
              onChange={(event) => {
                const target = chapters.find((chapter) => chapter.id === event.target.value);
                if (target) {
                  onSelectChapter(target);
                }
              }}
              className="h-9 max-w-44 rounded-lg border border-line bg-elevated px-2.5 text-xs text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
            >
              {chapters.map((chapter) => (
                <option key={chapter.id} value={chapter.id}>
                  Cap. {chapter.label}
                  {chapter.title ? ` — ${chapter.title}` : ''}
                </option>
              ))}
            </select>

            <Button
              size="sm"
              variant="secondary"
              disabled={!nextChapter}
              aria-label="Siguiente capítulo"
              onClick={() => {
                if (nextChapter) {
                  onSelectChapter(nextChapter);
                }
              }}
              className="px-2"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        ) : null}

        <Button
          size="sm"
          variant="secondary"
          aria-pressed={readingMode === 'single'}
          leftIcon={
            readingMode === 'cascade' ? (
              <Rows3 className="size-3.5" aria-hidden="true" />
            ) : (
              <Columns2 className="size-3.5" aria-hidden="true" />
            )
          }
          onClick={onToggleReadingMode}
        >
          {readingMode === 'cascade' ? 'Cascada' : 'Página'}
        </Button>

        <Button
          size="sm"
          variant="ghost"
          aria-label={fitMode === 'width' ? 'Ajustar a pantalla' : 'Ancho completo'}
          title={fitMode === 'width' ? 'Cambiar a Ajustar' : 'Cambiar a Ancho completo'}
          leftIcon={
            fitMode === 'width' ? (
              <Minimize2 className="size-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="size-3.5" aria-hidden="true" />
            )
          }
          onClick={onToggleFitMode}
        >
          {fitMode === 'width' ? 'Ancho' : 'Ajustar'}
        </Button>

        {activeChapter ? (
          <Button
            size="sm"
            variant={isCurrentRead ? 'secondary' : 'primary'}
            leftIcon={<CheckCircle2 className="size-3.5" aria-hidden="true" />}
            onClick={onMarkRead}
          >
            {isCurrentRead
              ? `Cap. ${chapterLabel} leído`
              : `Marcar Cap. ${chapterLabel} como leído`}
          </Button>
        ) : null}

        <button
          type="button"
          aria-label="Cerrar lector"
          onClick={onClose}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated text-ink-secondary hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
