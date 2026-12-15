import { BookmarkCheck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { CategoryBadge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Tabs, type TabItem } from '@/components/ui/Tabs';

type LibraryTab = 'ALL' | 'ANIME' | 'DONGHUA' | 'MANGA';

const LIBRARY_TABS: readonly TabItem<LibraryTab>[] = [
  { value: 'ALL', label: 'Todos', badge: 0 },
  { value: 'ANIME', label: 'Anime', badge: 0 },
  { value: 'DONGHUA', label: 'Donghua', badge: 0 },
  { value: 'MANGA', label: 'Manga', badge: 0 },
];

export default function LibraryPage() {
  const [activeTab, setActiveTab] = useState<LibraryTab>('ALL');
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mi Biblioteca"
        subtitle="Organiza tus Anime, Donghua y Manga con estado, progreso y respaldo local."
        badge={activeTab !== 'ALL' ? <CategoryBadge category={activeTab} /> : undefined}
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
        title="Sin títulos guardados todavía"
        description="La persistencia local en IndexedDB se implementará en el Hito 2 y la vista completa de biblioteca en el Hito 4."
        actionLabel="Explorar catálogo"
        onAction={() => navigate('/descubrir')}
      />
    </div>
  );
}
