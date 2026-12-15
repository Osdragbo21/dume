import { useCallback, useMemo, useState } from 'react';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Toast, type ToastMessage } from '@/components/ui/Toast';
import { useWeeklySchedule } from '@/hooks/useWeeklySchedule';
import { type WeekdayKey, groupScheduleByLocalWeekday } from '@/lib/date';
import { formatTrackStatus } from '@/lib/media';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { TrackStatus } from '@/types/library';
import type { MediaSummary } from '@/types/media';
import { ScheduleGrid } from './ScheduleGrid';
import { ScheduleToolbar } from './ScheduleToolbar';
import {
  type ScheduleCategoryFilter,
  countGroupedSchedule,
  filterScheduleItems,
} from './scheduleFilters';

export default function SchedulePage() {
  const { items, weekRange, nowMs, isLoading, isError, error, refetch } = useWeeklySchedule();

  const [selectedDay, setSelectedDay] = useState<WeekdayKey>(() => weekRange.todayKey);
  const [category, setCategory] = useState<ScheduleCategoryFilter>('ALL');
  const [onlyLibrary, setOnlyLibrary] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const entriesMap = useLibraryStore((state) => state.entries);
  const upsertMediaEntry = useLibraryStore((state) => state.upsertMediaEntry);
  const removeEntry = useLibraryStore((state) => state.removeEntry);
  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);

  const libraryKeys = useMemo(() => new Set(Object.keys(entriesMap)), [entriesMap]);

  const filteredItems = useMemo(
    () =>
      filterScheduleItems(items, {
        category,
        onlyLibrary,
        libraryKeys,
      }),
    [items, category, onlyLibrary, libraryKeys],
  );

  const groupedByDay = useMemo(() => groupScheduleByLocalWeekday(filteredItems), [filteredItems]);
  const dayCounts = useMemo(() => countGroupedSchedule(groupedByDay), [groupedByDay]);

  const selectedDayDescriptor =
    weekRange.days.find((day) => day.key === selectedDay) ?? weekRange.days[0];
  const dayItems = groupedByDay[selectedDay];

  const timeZoneLabel = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local',
    [],
  );

  const handleQuickAdd = useCallback(
    async (
      media: MediaSummary,
      status: Extract<TrackStatus, 'ACTIVE' | 'PLANNED'>,
      title: string,
    ) => {
      await upsertMediaEntry({ media, status });
      const statusLabel = formatTrackStatus(status, media.category);
      setToast({
        id: `sched-add-${media.key}-${Date.now()}`,
        message: `«${title}» añadido como ${statusLabel}`,
        variant: 'success',
        actionLabel: 'Deshacer',
        onAction: () => {
          void removeEntry(media.key);
        },
      });
    },
    [upsertMediaEntry, removeEntry],
  );

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Estrenos de la semana"
        subtitle="Calendario semanal en tu zona horaria local con cuenta regresiva para Anime y Donghua."
        badge={
          <Badge variant="jade">
            {selectedDayDescriptor
              ? `${selectedDayDescriptor.fullLabel} ${selectedDayDescriptor.dateLabel}`
              : 'Calendario'}
          </Badge>
        }
      />

      <ScheduleToolbar
        weekRange={weekRange}
        selectedDay={selectedDay}
        dayCounts={dayCounts}
        category={category}
        onlyLibrary={onlyLibrary}
        libraryCount={libraryKeys.size}
        timeZoneLabel={timeZoneLabel}
        onSelectDay={setSelectedDay}
        onCategoryChange={setCategory}
        onToggleOnlyLibrary={() => setOnlyLibrary((prev) => !prev)}
      />

      <ScheduleGrid
        items={dayItems}
        dayLabel={selectedDayDescriptor?.fullLabel ?? 'día'}
        nowMs={nowMs}
        titleLanguage={titleLanguage}
        entriesMap={entriesMap}
        category={category}
        onlyLibrary={onlyLibrary}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => {
          void refetch();
        }}
        onDisableOnlyLibrary={() => setOnlyLibrary(false)}
        onResetCategory={() => setCategory('ALL')}
        onQuickAdd={(media, status, title) => {
          void handleQuickAdd(media, status, title);
        }}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </PageContainer>
  );
}
