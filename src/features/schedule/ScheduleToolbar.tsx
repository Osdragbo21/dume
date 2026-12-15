import { BookmarkCheck, Globe2 } from 'lucide-react';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { cn } from '@/lib/cn';
import type { LocalWeekRange, WeekdayKey } from '@/lib/date';
import type { ScheduleCategoryFilter } from './scheduleFilters';

const CATEGORY_OPTIONS: ReadonlyArray<{ value: ScheduleCategoryFilter; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'ANIME', label: 'Anime' },
  { value: 'DONGHUA', label: 'Donghua' },
];

export interface ScheduleToolbarProps {
  weekRange: LocalWeekRange;
  selectedDay: WeekdayKey;
  dayCounts: Record<WeekdayKey, number>;
  category: ScheduleCategoryFilter;
  onlyLibrary: boolean;
  libraryCount: number;
  timeZoneLabel: string;
  onSelectDay: (day: WeekdayKey) => void;
  onCategoryChange: (category: ScheduleCategoryFilter) => void;
  onToggleOnlyLibrary: () => void;
}

export function ScheduleToolbar({
  weekRange,
  selectedDay,
  dayCounts,
  category,
  onlyLibrary,
  libraryCount,
  timeZoneLabel,
  onSelectDay,
  onCategoryChange,
  onToggleOnlyLibrary,
}: ScheduleToolbarProps) {
  const weekdayTabs: readonly TabItem<WeekdayKey>[] = weekRange.days.map((day) => ({
    value: day.key,
    label: day.isToday ? `${day.shortLabel} · Hoy` : `${day.shortLabel} ${day.dayNumber}`,
    badge: dayCounts[day.key],
  }));

  return (
    <section aria-label="Selector semanal y filtros de estrenos" className="space-y-4">
      <div className="min-w-0 max-w-full overflow-hidden">
        <Tabs
          items={weekdayTabs}
          value={selectedDay}
          onChange={onSelectDay}
          layoutId="schedule-weekday-tabs"
          ariaLabel="Días de la semana"
          className="w-full sm:w-auto scroll-smooth"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={onlyLibrary}
            onClick={onToggleOnlyLibrary}
            className={cn(
              'inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold cursor-pointer transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
              onlyLibrary
                ? 'border-jade/50 bg-jade-soft text-jade'
                : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink',
            )}
          >
            <BookmarkCheck className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Solo mi biblioteca</span>
            {libraryCount > 0 ? (
              <span className="rounded-full bg-elevated px-1.5 py-0.5 text-[11px] tabular-nums text-ink-secondary">
                {libraryCount}
              </span>
            ) : null}
          </button>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filtrar estrenos por categoría"
          >
            {CATEGORY_OPTIONS.map((option) => {
              const selected = category === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onCategoryChange(option.value)}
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
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
          <Globe2 className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
          <span>Hora local ({timeZoneLabel})</span>
        </span>
      </div>
    </section>
  );
}
