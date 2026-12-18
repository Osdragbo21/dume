import { cn } from '@/lib/cn';
import type { CategoryBreakdownItem, LibraryStats } from '@/lib/libraryStats';
import type { MediaCategory } from '@/types/media';

const CATEGORY_META: Record<MediaCategory, { label: string; color: string; barClass: string }> = {
  ANIME: { label: 'Anime', color: 'var(--brand-accent)', barClass: 'bg-accent' },
  DONGHUA: { label: 'Donghua', color: 'var(--brand-jade)', barClass: 'bg-jade' },
  MANGA: { label: 'Manga', color: 'var(--brand-gold)', barClass: 'bg-gold' },
};

function CategoryDonutChart({
  breakdown,
  total,
}: {
  breakdown: CategoryBreakdownItem[];
  total: number;
}) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;

  const segments = breakdown.reduce<
    Array<CategoryBreakdownItem & { length: number; dashOffset: number }>
  >((acc, item) => {
    const length = total > 0 ? (item.count / total) * circumference : 0;
    const prevUsed = acc.reduce((sum, segment) => sum + segment.length, 0);
    acc.push({
      ...item,
      length,
      dashOffset: -prevUsed,
    });
    return acc;
  }, []);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative size-32 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="var(--surface-muted)"
            strokeWidth="12"
          />
          {segments.map((segment) =>
            segment.length > 0 ? (
              <circle
                key={segment.category}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={CATEGORY_META[segment.category].color}
                strokeWidth="12"
                strokeDasharray={`${segment.length} ${circumference}`}
                strokeDashoffset={segment.dashOffset}
              />
            ) : null,
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-bold tabular-nums text-ink">{total}</span>
          <span className="text-[11px] text-ink-muted">obras</span>
        </div>
      </div>

      <div className="w-full space-y-2.5">
        {breakdown.map((item) => {
          const meta = CATEGORY_META[item.category];
          return (
            <div key={item.category} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-ink">{meta.label}</span>
                <span className="tabular-nums text-ink-secondary">
                  {item.count} ({item.percentage}%)
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-elevated">
                <div
                  className={cn('h-full rounded-full transition-all', meta.barClass)}
                  style={{ width: `${item.percentage}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LibraryStatsCharts({ stats }: { stats: LibraryStats }) {
  const maxMonthlyCount = Math.max(
    0,
    ...stats.monthlyActivity.map((bucket) => Math.max(bucket.activityCount, bucket.completedCount)),
  );

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section
        aria-label="Proporción por categoría"
        className="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-card"
      >
        <h3 className="text-sm font-semibold text-ink">Proporción Anime · Donghua · Manga</h3>
        <CategoryDonutChart breakdown={stats.categoryBreakdown} total={stats.totalEntries} />
      </section>

      <section
        aria-label="Géneros dominantes"
        className="space-y-3.5 rounded-2xl border border-line bg-surface p-5 shadow-card"
      >
        <h3 className="text-sm font-semibold text-ink">Top géneros en tu biblioteca</h3>
        {stats.topGenres.length === 0 ? (
          <p className="text-xs text-ink-muted">
            Sin géneros registrados todavía en tus fichas guardadas.
          </p>
        ) : (
          <div className="space-y-2.5">
            {stats.topGenres.map((genre) => (
              <div key={genre.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">{genre.label}</span>
                  <span className="tabular-nums text-ink-secondary">{genre.count}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-elevated">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.max(genre.percentage, 6)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section
        aria-label="Distribución de puntuaciones"
        className="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-card"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">Distribución de puntuaciones (1–10)</h3>
          <span className="text-xs text-ink-muted">{stats.scoredCount} evaluadas</span>
        </div>

        <div className="grid h-36 grid-cols-10 items-end gap-1.5 pt-4">
          {stats.scoreDistribution.map((bucket) => (
            <div key={bucket.score} className="flex h-full flex-col items-center justify-end gap-1">
              <span className="text-[10px] tabular-nums text-ink-muted">
                {bucket.count > 0 ? bucket.count : ''}
              </span>
              <div className="flex h-24 w-full items-end rounded-md bg-elevated/70 p-0.5">
                <div
                  className={cn(
                    'w-full rounded-sm transition-all',
                    bucket.count > 0 ? 'bg-gold' : 'bg-transparent',
                  )}
                  style={{
                    height: bucket.count > 0 ? `${Math.max(bucket.percentage, 10)}%` : '0%',
                  }}
                />
              </div>
              <span className="text-[11px] font-medium tabular-nums text-ink-secondary">
                {bucket.score}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section
        aria-label="Ritmo mensual reciente"
        className="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-card"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">Ritmo reciente (últimos 6 meses)</h3>
          <span className="text-[11px] text-ink-muted">Inicios y completados</span>
        </div>

        {!stats.hasMonthlyActivity ? (
          <p className="py-8 text-center text-xs text-ink-muted">
            Sin fechas registradas en los últimos 6 meses.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="grid h-36 grid-cols-6 items-end gap-2 pt-4">
              {stats.monthlyActivity.map((bucket) => {
                const activityHeight =
                  maxMonthlyCount > 0 && bucket.activityCount > 0
                    ? Math.max(Math.round((bucket.activityCount / maxMonthlyCount) * 100), 12)
                    : 0;
                const completedHeight =
                  maxMonthlyCount > 0 && bucket.completedCount > 0
                    ? Math.max(Math.round((bucket.completedCount / maxMonthlyCount) * 100), 12)
                    : 0;

                return (
                  <div
                    key={bucket.key}
                    className="flex h-full flex-col items-center justify-end gap-1"
                  >
                    <div className="flex h-24 w-full items-end justify-center gap-1 rounded-md bg-elevated/50 px-1 py-0.5">
                      <div
                        title={`${bucket.label}: ${bucket.activityCount} iniciadas/añadidas`}
                        className="w-2.5 rounded-sm bg-accent"
                        style={{ height: `${activityHeight}%` }}
                      />
                      <div
                        title={`${bucket.label}: ${bucket.completedCount} completadas`}
                        className="w-2.5 rounded-sm bg-jade"
                        style={{ height: `${completedHeight}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-ink-secondary">
                      {bucket.label}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-accent" aria-hidden="true" />
                Iniciadas / añadidas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-jade" aria-hidden="true" />
                Completadas
              </span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
