import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ContinueCard } from '@/components/media/ContinueCard';
import { EpisodeCard } from '@/components/media/EpisodeCard';
import { HeroSpotlight } from '@/components/media/HeroSpotlight';
import { MediaCarousel } from '@/components/media/MediaCarousel';
import { PosterCard } from '@/components/media/PosterCard';
import { SplitMediaCard } from '@/components/media/SplitMediaCard';
import { Badge } from '@/components/ui/Badge';
import {
  HERO_SLIDES,
  PREVIEW_CONTINUE_ITEMS,
  PREVIEW_EPISODES,
  PREVIEW_SEASONAL_SPLIT,
  PREVIEW_TRENDING,
} from '@/lib/previewData';
import { usePreferencesStore } from '@/stores/usePreferencesStore';

export default function DashboardPage() {
  const navigate = useNavigate();
  const hideEpisodeSpoilers = usePreferencesStore((state) => state.hideEpisodeSpoilers);

  // Estado local temporal de demostración (sin persistencia; se reemplaza en Hito 4)
  const [progressOffsets, setProgressOffsets] = useState<Record<string, number>>({});
  const [episodeProgress, setEpisodeProgress] = useState(2);

  const handleIncrementContinue = (id: string, base: number, total: number): void => {
    setProgressOffsets((prev) => {
      const current = prev[id] ?? base;
      const next = Math.min(total, current + 1);
      return { ...prev, [id]: next };
    });
  };

  return (
    <div className="space-y-12">
      <HeroSpotlight slides={HERO_SLIDES} />

      <div className="mx-auto w-full max-w-[1400px] space-y-12 px-4 sm:px-6 lg:px-8">
        <MediaCarousel
          title="Seguir viendo y leyendo"
          subtitle="Retoma tu progreso en un toque con actualización optimista (+1)."
          viewAllTo="/biblioteca"
          viewAllLabel="Mi biblioteca"
        >
          {PREVIEW_CONTINUE_ITEMS.map((item) => {
            const current = progressOffsets[item.id] ?? item.currentProgress;
            const remaining = Math.max(0, item.totalCount - current);
            const prefix = item.category === 'MANGA' ? 'Cap.' : 'E';

            return (
              <ContinueCard
                key={item.id}
                category={item.category}
                seriesTitle={item.seriesTitle}
                episodeLabel={`${prefix}${current}`}
                episodeTitle={item.episodeTitle}
                currentProgress={current}
                totalCount={item.totalCount}
                remainingText={
                  remaining === 0 ? 'Completado' : `${remaining} ${item.unitLabel} restantes`
                }
                artStyle={item.artStyle}
                onIncrement={() =>
                  handleIncrementContinue(item.id, item.currentProgress, item.totalCount)
                }
              />
            );
          })}
        </MediaCarousel>

        <MediaCarousel
          title="Tendencias"
          subtitle="Anime, Donghua y Manga destacados del catálogo."
          viewAllTo="/descubrir"
          viewAllLabel="Ver todo"
        >
          {PREVIEW_TRENDING.map((item) => (
            <PosterCard
              key={item.id}
              category={item.category}
              title={item.title}
              subtitle={item.subtitle}
              score={item.score}
              artStyle={item.artStyle}
              onClick={() => navigate('/descubrir')}
            />
          ))}
        </MediaCarousel>

        <MediaCarousel
          title="Popular esta temporada"
          subtitle="Tarjetas divididas con cuenta regresiva, estudio y géneros."
          viewAllTo="/estrenos"
          viewAllLabel="Calendario"
        >
          {PREVIEW_SEASONAL_SPLIT.map((item) => (
            <SplitMediaCard
              key={item.id}
              className="w-[330px] sm:w-[390px]"
              category={item.category}
              title={item.title}
              studio={item.studio}
              airingLabel={item.airingLabel}
              countdown={item.countdown}
              sourceLabel={item.sourceLabel}
              score={item.score}
              rank={item.rank}
              synopsis={item.synopsis}
              genres={item.genres}
              artStyle={item.artStyle}
              onQuickAdd={() => navigate('/biblioteca')}
            />
          ))}
        </MediaCarousel>

        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
                  Episodios interactivos
                </h2>
                <Badge variant={hideEpisodeSpoilers ? 'jade' : 'default'}>
                  {hideEpisodeSpoilers
                    ? `Anti-spoilers activo (progreso E${episodeProgress})`
                    : 'Spoilers visibles'}
                </Badge>
              </div>
              <p className="text-xs text-ink-secondary sm:text-sm">
                Pasa el cursor o abre un episodio en móvil para ver su sinopsis protegida contra spoilers.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PREVIEW_EPISODES.map((ep) => (
              <EpisodeCard
                key={ep.number}
                number={ep.number}
                seriesTitle={ep.seriesTitle}
                title={ep.title}
                airedAt={ep.airedAt}
                duration={ep.duration}
                synopsis={ep.synopsis}
                isFiller={ep.isFiller}
                userProgress={episodeProgress}
                hideEpisodeSpoilers={hideEpisodeSpoilers}
                artStyle={ep.artStyle}
                onMarkWatched={(num) => setEpisodeProgress(num)}
              />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
