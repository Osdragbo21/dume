import { Compass, Search } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { MediaCardSkeleton } from '@/components/ui/Skeleton';
import { Tabs, type TabItem } from '@/components/ui/Tabs';

type DiscoverTab = 'ALL' | 'ANIME' | 'DONGHUA' | 'MANGA';

const DISCOVER_TABS: readonly TabItem<DiscoverTab>[] = [
  { value: 'ALL', label: 'Todo' },
  { value: 'ANIME', label: 'Anime' },
  { value: 'DONGHUA', label: 'Donghua' },
  { value: 'MANGA', label: 'Manga' },
];

export default function DiscoverPage() {
  const [category, setCategory] = useState<DiscoverTab>('ALL');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Descubrir"
        subtitle="Explora tendencias y busca títulos por categoría, género y estado de emisión."
        badge={<Badge>Hito 3</Badge>}
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          items={DISCOVER_TABS}
          value={category}
          onChange={setCategory}
          layoutId="discover-category-tabs"
          ariaLabel="Categorías para descubrir"
        />

        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            disabled
            aria-label="Buscar títulos (disponible en Hito 3)"
            placeholder="Búsqueda disponible en Hito 3…"
            className="min-h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-4 text-sm text-ink placeholder:text-ink-muted opacity-75 cursor-not-allowed"
          />
        </div>
      </div>

      <EmptyState
        icon={<Compass className="size-7" aria-hidden="true" />}
        title="Catálogo en preparación"
        description="En el Hito 1 conectaremos AniList GraphQL con rate limiter y en el Hito 3 habilitarás la búsqueda reactiva unificada para Anime, Donghua y Manga."
      />

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <MediaCardSkeleton key={idx} />
        ))}
      </div>
    </div>
  );
}
