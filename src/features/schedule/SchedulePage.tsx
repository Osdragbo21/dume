import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { Toast, type ToastMessage } from '@/components/ui/Toast';
import { useTrackedAiringStatus } from '@/hooks/useTrackedAiringStatus';
import { type UpcomingSeasonCategory, useUpcomingSeason } from '@/hooks/useUpcomingSeason';
import { useWeeklySchedule } from '@/hooks/useWeeklySchedule';
import { cn } from '@/lib/cn';
import { isFamilyFriendlyMedia } from '@/lib/contentFilter';
import { type WeekdayKey, groupScheduleByLocalWeekday } from '@/lib/date';
import { formatTrackStatus } from '@/lib/media';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { TrackStatus } from '@/types/library';
import type { MediaSummary } from '@/types/media';
import { PersonalScheduleView } from './PersonalScheduleView';
import { ScheduleGrid } from './ScheduleGrid';
import { ScheduleToolbar } from './ScheduleToolbar';
import { UpcomingSeasonView } from './UpcomingSeasonView';
import { buildPersonalScheduleEntries } from './personalScheduleHelpers';
import {
  type ScheduleCategoryFilter,
  countGroupedSchedule,
  filterScheduleItems,
} from './scheduleFilters';

type ScheduleViewMode = 'all' | 'mine' | 'upcoming';

const CATEGORY_FILTER_OPTIONS: ReadonlyArray<{ value: ScheduleCategoryFilter; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'ANIME', label: 'Anime' },
  { value: 'DONGHUA', label: 'Donghua' },
];

export default function SchedulePage() {
  const [searchParams] = useSearchParams();
  const { items, weekRange, nowMs, isLoading, isError, error, refetch } = useWeeklySchedule();
  const trackedQuery = useTrackedAiringStatus();

  const [scheduleMode, setScheduleMode] = useState<ScheduleViewMode>(() =>
    searchParams.get('tab') === 'proxima' ? 'upcoming' : 'all',
  );
  const [selectedDay, setSelectedDay] = useState<WeekdayKey>(() => weekRange.todayKey);
  const [category, setCategory] = useState<ScheduleCategoryFilter>('ALL');
  const [upcomingCategory, setUpcomingCategory] = useState<UpcomingSeasonCategory>('ALL');
  const [onlyLibrary, setOnlyLibrary] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const entriesMap = useLibraryStore((state) => state.entries);
  const upsertMediaEntry = useLibraryStore((state) => state.upsertMediaEntry);
  const removeEntry = useLibraryStore((state) => state.removeEntry);
  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);
  const familyFriendly = usePreferencesStore((state) => state.familyFriendly);

  const upcomingQuery = useUpcomingSeason({
    category: upcomingCategory,
    enabled: scheduleMode === 'upcoming',
  });

  const libraryKeys = useMemo(() => new Set(Object.keys(entriesMap)), [entriesMap]);

  const filteredItems = useMemo(() => {
    const base = filterScheduleItems(items, {
      category,
      onlyLibrary,
      libraryKeys,
    });
    return familyFriendly ? base.filter((item) => isFamilyFriendlyMedia(item.media)) : base;
  }, [items, category, onlyLibrary, libraryKeys, familyFriendly]);

  const groupedByDay = useMemo(() => groupScheduleByLocalWeekday(filteredItems), [filteredItems]);
  const dayCounts = useMemo(() => countGroupedSchedule(groupedByDay), [groupedByDay]);

  const personalEntries = useMemo(
    () => buildPersonalScheduleEntries(entriesMap, trackedQuery.statusById, category),
    [entriesMap, trackedQuery.statusById, category],
  );

  const selectedDayDescriptor =
    weekRange.days.find((day) => day.key === selectedDay) ?? weekRange.days[0];
  const dayItems = groupedByDay[selectedDay];

  const timeZoneLabel = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local',
    [],
  );

  const modeTabs: readonly TabItem<ScheduleViewMode>[] = [
    { value: 'all', label: 'Todos los estrenos' },
    {
      value: 'mine',
      label: 'Mi calendario',
      badge: personalEntries.length > 0 ? personalEntries.length : undefined,
    },
    { value: 'upcoming', label: 'Próxima temporada' },
  ];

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
            {scheduleMode === 'mine'
              ? 'Tu seguimiento activo'
              : scheduleMode === 'upcoming'
                ? upcomingQuery.nextSeason.label
                : selectedDayDescriptor
                  ? `${selectedDayDescriptor.fullLabel} ${selectedDayDescriptor.dateLabel}`
                  : 'Calendario'}
          </Badge>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={modeTabs}
          value={scheduleMode}
          onChange={setScheduleMode}
          layoutId="schedule-mode-tabs"
          ariaLabel="Modo de calendario"
        />
      </div>

      {scheduleMode === 'all' ? (
        <>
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
        </>
      ) : scheduleMode === 'mine' ? (
        <div className="space-y-5">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filtrar mi calendario por categoría"
          >
            {CATEGORY_FILTER_OPTIONS.map((option) => {
              const selected = category === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCategory(option.value)}
                  className={cn(
                    'min-h-10 rounded-full border px-3 text-xs font-medium cursor-pointer transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    selected
                      ? 'border-accent/50 bg-accent-soft text-accent'
                      : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink',
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <PersonalScheduleView
            items={personalEntries}
            nowMs={nowMs}
            titleLanguage={titleLanguage}
            isLoading={trackedQuery.isLoading}
            isError={trackedQuery.isError}
            error={trackedQuery.error}
            onRetry={() => {
              void trackedQuery.refetch();
            }}
            onSwitchToAll={() => setScheduleMode('all')}
          />
        </div>
      ) : (
        <UpcomingSeasonView
          nextSeason={upcomingQuery.nextSeason}
          items={upcomingQuery.items}
          category={upcomingCategory}
          titleLanguage={titleLanguage}
          entriesMap={entriesMap}
          isLoading={upcomingQuery.isLoading}
          isError={upcomingQuery.isError}
          error={upcomingQuery.error}
          hasNextPage={upcomingQuery.hasNextPage}
          isFetchingNextPage={upcomingQuery.isFetchingNextPage}
          onCategoryChange={setUpcomingCategory}
          onRetry={() => {
            void upcomingQuery.refetch();
          }}
          onLoadMore={() => {
            void upcomingQuery.fetchNextPage();
          }}
          onPlanMedia={(media, title) => {
            void handleQuickAdd(media, 'PLANNED', title);
          }}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </PageContainer>
  );
}
