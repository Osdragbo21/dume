import { Compass } from 'lucide-react';
import { useNavigate } from 'react-router';
import { ContinueCard } from '@/components/media/ContinueCard';
import { MediaCarousel } from '@/components/media/MediaCarousel';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatMediaFormat, getMediaDetailPath, getPreferredTitle } from '@/lib/media';
import { getMediaTotalCount } from '@/stores/useLibraryStore';
import type { LibraryEntry, TitleLanguage } from '@/types/library';
import { computeNextChapterNumber, computeNextEpisodeNumber } from './dashboardHelpers';

export interface DashboardContinueSectionProps {
  activeEntries: readonly LibraryEntry[];
  titleLanguage: TitleLanguage;
  canPlayExternal?: boolean;
  canReadExternalManga?: boolean;
  onIncrement: (entry: LibraryEntry, title: string) => void;
  onPlayEpisode?: (entry: LibraryEntry, episodeNumber: number, title: string) => void;
  onReadChapter?: (entry: LibraryEntry, chapterNumber: number, title: string) => void;
}

export function DashboardContinueSection({
  activeEntries,
  titleLanguage,
  canPlayExternal = false,
  canReadExternalManga = false,
  onIncrement,
  onPlayEpisode,
  onReadChapter,
}: DashboardContinueSectionProps) {
  const navigate = useNavigate();

  if (activeEntries.length === 0) {
    return (
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
            Continuar viendo y leyendo
          </h2>
          <p className="text-xs text-ink-secondary sm:text-sm">
            Tus series y lecturas activas aparecerán aquí para sumar +1 al instante.
          </p>
        </div>
        <EmptyState
          icon={<Compass className="size-6" aria-hidden="true" />}
          title="Aún no tienes series activas"
          description="Añade algún Anime, Donghua o Manga desde Descubrir para retomar tu progreso en un toque."
          actionLabel="Explorar tendencias"
          onAction={() => navigate('/descubrir')}
        />
      </section>
    );
  }

  return (
    <section>
      <MediaCarousel
        title="Continuar viendo y leyendo"
        subtitle="Retoma tu progreso en un toque con actualización optimista (+1)."
        viewAllTo="/biblioteca"
        viewAllLabel="Mi biblioteca"
      >
        {activeEntries.map((entry) => {
          const title = getPreferredTitle(entry.snapshot.titles, titleLanguage);
          const total = getMediaTotalCount(entry);
          const prefix = entry.category === 'MANGA' ? 'Cap.' : 'Ep.';
          const remaining =
            total !== null && total > 0 ? Math.max(0, total - entry.progress) : null;
          const unitLabel = entry.category === 'MANGA' ? 'caps' : 'eps';
          const remainingText =
            remaining === null
              ? `${entry.progress} ${unitLabel}`
              : remaining === 0
                ? 'Completado'
                : `${remaining} ${unitLabel} restantes`;

          const canPlayEntry = Boolean(
            canPlayExternal && onPlayEpisode && entry.category !== 'MANGA',
          );
          const nextEpisodeNumber = canPlayEntry ? computeNextEpisodeNumber(entry) : null;
          const canReadEntry = Boolean(
            canReadExternalManga && onReadChapter && entry.category === 'MANGA',
          );
          const nextChapterNumber = canReadEntry ? computeNextChapterNumber(entry) : null;

          return (
            <ContinueCard
              key={entry.id}
              category={entry.category}
              seriesTitle={title}
              episodeLabel={`${prefix} ${entry.progress}`}
              episodeTitle={formatMediaFormat(entry.snapshot.format)}
              currentProgress={entry.progress}
              totalCount={total}
              remainingText={remainingText}
              imageUrl={entry.snapshot.coverImage.extraLarge || entry.snapshot.coverImage.large}
              to={getMediaDetailPath(entry.category, entry.anilistId)}
              playEpisodeNumber={nextEpisodeNumber}
              onPlayEpisode={
                canPlayEntry && nextEpisodeNumber !== null
                  ? () => onPlayEpisode!(entry, nextEpisodeNumber, title)
                  : undefined
              }
              readChapterNumber={nextChapterNumber}
              onReadChapter={
                canReadEntry && nextChapterNumber !== null
                  ? () => onReadChapter!(entry, nextChapterNumber, title)
                  : undefined
              }
              onIncrement={() => onIncrement(entry, title)}
            />
          );
        })}
      </MediaCarousel>
    </section>
  );
}
