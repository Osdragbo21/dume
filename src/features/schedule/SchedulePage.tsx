import { useState } from 'react';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { SplitMediaCard } from '@/components/media/SplitMediaCard';
import { Badge } from '@/components/ui/Badge';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { PREVIEW_SEASONAL_SPLIT } from '@/lib/previewData';

type Weekday = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';

const WEEKDAY_TABS: readonly TabItem<Weekday>[] = [
  { value: 'MON', label: 'Lun' },
  { value: 'TUE', label: 'Mar' },
  { value: 'WED', label: 'Mié' },
  { value: 'THU', label: 'Jue' },
  { value: 'FRI', label: 'Vie' },
  { value: 'SAT', label: 'Sáb' },
  { value: 'SUN', label: 'Dom' },
];

export default function SchedulePage() {
  const [day, setDay] = useState<Weekday>('MON');

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Estrenos de la semana"
        subtitle="Calendario semanal en tu zona horaria local con cuenta regresiva para Anime y Donghua."
        badge={<Badge variant="jade">Hito 6</Badge>}
      />

      <Tabs
        items={WEEKDAY_TABS}
        value={day}
        onChange={setDay}
        layoutId="schedule-weekday-tabs"
        ariaLabel="Días de la semana"
      />

      <div className="grid gap-4 md:grid-cols-2">
        {PREVIEW_SEASONAL_SPLIT.map((item) => (
          <SplitMediaCard
            key={`${day}-${item.id}`}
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
        ))}
      </div>
    </PageContainer>
  );
}
