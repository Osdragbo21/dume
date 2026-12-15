import { Columns2, LayoutGrid, ListOrdered, Search } from 'lucide-react';
import { useState } from 'react';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { MediaListRow } from '@/components/media/MediaListRow';
import { PosterCard } from '@/components/media/PosterCard';
import { SplitMediaCard } from '@/components/media/SplitMediaCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import {
  PREVIEW_RANKING_ROWS,
  PREVIEW_SEASONAL_SPLIT,
  PREVIEW_TRENDING,
} from '@/lib/previewData';

type DiscoverTab = 'ALL' | 'ANIME' | 'DONGHUA' | 'MANGA';
type DiscoverView = 'posters' | 'split' | 'ranking';

const DISCOVER_TABS: readonly TabItem<DiscoverTab>[] = [
  { value: 'ALL', label: 'Todo' },
  { value: 'ANIME', label: 'Anime' },
  { value: 'DONGHUA', label: 'Donghua' },
  { value: 'MANGA', label: 'Manga' },
];

export default function DiscoverPage() {
  const [category, setCategory] = useState<DiscoverTab>('ALL');
  const [view, setView] = useState<DiscoverView>('posters');

  const filteredPosters =
    category === 'ALL'
      ? PREVIEW_TRENDING
      : PREVIEW_TRENDING.filter((item) => item.category === category);

  const filteredSeasonal =
    category === 'ALL'
      ? PREVIEW_SEASONAL_SPLIT
      : PREVIEW_SEASONAL_SPLIT.filter((item) => item.category === category);

  const filteredRanking =
    category === 'ALL'
      ? PREVIEW_RANKING_ROWS
      : PREVIEW_RANKING_ROWS.filter((item) => item.category === category);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Descubrir"
        subtitle="Explora tendencias, temporadas y rankings unificados de Anime, Donghua y Manga."
        badge={<Badge variant="accent">Catálogo Hito 3</Badge>}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          items={DISCOVER_TABS}
          value={category}
          onChange={setCategory}
          layoutId="discover-category-tabs"
          ariaLabel="Categorías para descubrir"
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              disabled
              aria-label="Buscar títulos (disponible en Hito 3)"
              placeholder="Búsqueda en Hito 3…"
              className="min-h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-4 text-sm text-ink placeholder:text-ink-muted opacity-75 cursor-not-allowed"
            />
          </div>

          <div className="flex items-center gap-1.5" role="group" aria-label="Modo de visualización">
            <Button
              size="sm"
              variant={view === 'posters' ? 'primary' : 'secondary'}
              leftIcon={<LayoutGrid className="size-3.5" aria-hidden="true" />}
              onClick={() => setView('posters')}
            >
              Pósters
            </Button>
            <Button
              size="sm"
              variant={view === 'split' ? 'primary' : 'secondary'}
              leftIcon={<Columns2 className="size-3.5" aria-hidden="true" />}
              onClick={() => setView('split')}
            >
              Temporada
            </Button>
            <Button
              size="sm"
              variant={view === 'ranking' ? 'primary' : 'secondary'}
              leftIcon={<ListOrdered className="size-3.5" aria-hidden="true" />}
              onClick={() => setView('ranking')}
            >
              Ranking
            </Button>
          </div>
        </div>
      </div>

      {view === 'posters' ? (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {filteredPosters.map((item) => (
            <PosterCard
              key={item.id}
              className="w-full sm:w-full"
              category={item.category}
              title={item.title}
              subtitle={item.subtitle}
              score={item.score}
              artStyle={item.artStyle}
            />
          ))}
        </div>
      ) : null}

      {view === 'split' ? (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredSeasonal.length > 0 ? (
            filteredSeasonal.map((item) => (
              <SplitMediaCard
                key={item.id}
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
              />
            ))
          ) : (
            <p className="text-sm text-ink-secondary">
              No hay estrenos estacionales en esta categoría de muestra.
            </p>
          )}
        </div>
      ) : null}

      {view === 'ranking' ? (
        <div className="space-y-2.5">
          {filteredRanking.map((item) => (
            <MediaListRow
              key={item.id}
              rank={item.rank}
              category={item.category}
              title={item.title}
              genres={item.genres}
              score={item.score}
              popularityLabel={item.popularityLabel}
              formatLabel={item.formatLabel}
              countLabel={item.countLabel}
              seasonLabel={item.seasonLabel}
              statusLabel={item.statusLabel}
              artStyle={item.artStyle}
            />
          ))}
        </div>
      ) : null}
    </PageContainer>
  );
}
