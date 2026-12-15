import { BookmarkCheck, LayoutGrid, List } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { CategoryBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListRowSkeleton, MediaCardSkeleton } from '@/components/ui/Skeleton';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { usePreferencesStore } from '@/stores/usePreferencesStore';

type LibraryTab = 'ALL' | 'ANIME' | 'DONGHUA' | 'MANGA';

const LIBRARY_TABS: readonly TabItem<LibraryTab>[] = [
  { value: 'ALL', label: 'Todos', badge: 0 },
  { value: 'ANIME', label: 'Anime', badge: 0 },
  { value: 'DONGHUA', label: 'Donghua', badge: 0 },
  { value: 'MANGA', label: 'Manga', badge: 0 },
];

export default function LibraryPage() {
  const [activeTab, setActiveTab] = useState<LibraryTab>('ALL');
  const defaultLibraryView = usePreferencesStore((state) => state.defaultLibraryView);
  const setDefaultLibraryView = usePreferencesStore((state) => state.setDefaultLibraryView);
  const navigate = useNavigate();

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Mi Biblioteca"
        subtitle="Organiza tus Anime, Donghua y Manga con progreso instantáneo y respaldo local."
        badge={activeTab !== 'ALL' ? <CategoryBadge category={activeTab} /> : undefined}
        actions={
          <div className="flex items-center gap-1.5" role="group" aria-label="Vista de biblioteca">
            <Button
              size="sm"
              variant={defaultLibraryView === 'grid' ? 'primary' : 'secondary'}
              leftIcon={<LayoutGrid className="size-3.5" aria-hidden="true" />}
              onClick={() => setDefaultLibraryView('grid')}
            >
              Cuadrícula
            </Button>
            <Button
              size="sm"
              variant={defaultLibraryView === 'list' ? 'primary' : 'secondary'}
              leftIcon={<List className="size-3.5" aria-hidden="true" />}
              onClick={() => setDefaultLibraryView('list')}
            >
              Lista
            </Button>
          </div>
        }
      />

      <Tabs
        items={LIBRARY_TABS}
        value={activeTab}
        onChange={setActiveTab}
        layoutId="library-category-tabs"
        ariaLabel="Filtrar biblioteca por categoría"
      />

      <EmptyState
        icon={<BookmarkCheck className="size-7" aria-hidden="true" />}
        title="Tu biblioteca local está lista para estrenarse"
        description="En el Hito 2 conectaremos IndexedDB (idb) y en el Hito 4 podrás alternar tus obras entre pósters y vista de lista con +1 en un toque."
        actionLabel="Explorar catálogo"
        onAction={() => navigate('/descubrir')}
      />

      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Vista previa de esqueletos ({defaultLibraryView === 'grid' ? 'Cuadrícula 2:3' : 'Lista'})
        </p>
        {defaultLibraryView === 'grid' ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <MediaCardSkeleton key={idx} />
            ))}
          </div>
        ) : (
          <div className="space-y-2.5">
            {Array.from({ length: 3 }).map((_, idx) => (
              <ListRowSkeleton key={idx} />
            ))}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
