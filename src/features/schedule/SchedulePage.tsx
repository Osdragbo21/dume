import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Tabs, type TabItem } from '@/components/ui/Tabs';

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
    <div className="space-y-6">
      <PageHeader
        title="Estrenos de la semana"
        subtitle="Calendario semanal en tu zona horaria local con cuenta regresiva para Anime y Donghua."
        badge={<Badge>Hito 6</Badge>}
      />

      <Tabs
        items={WEEKDAY_TABS}
        value={day}
        onChange={setDay}
        layoutId="schedule-weekday-tabs"
        ariaLabel="Días de la semana"
      />

      <EmptyState
        icon={<CalendarDays className="size-7" aria-hidden="true" />}
        title="Calendario semanal pendiente"
        description="Los horarios de emisión reales vía airingSchedules de AniList se integrarán en el Hito 6 sin consultar endpoints externos durante el Hito 0."
      />
    </div>
  );
}
