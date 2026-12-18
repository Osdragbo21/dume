import { BarChart3, Clock, Film, Star, Tv } from 'lucide-react';
import { useMemo } from 'react';
import { EmptyState } from '@/components/ui/EmptyState';
import { computeLibraryStats, formatWatchTimeLabel } from '@/lib/libraryStats';
import type { LibraryEntry, TrackStatus } from '@/types/library';
import { LibraryStatsCharts } from './LibraryStatsCharts';

export interface LibraryStatsViewProps {
  entries: readonly LibraryEntry[];
  onExploreCatalog: () => void;
}

const STATUS_PILLS: ReadonlyArray<{ status: TrackStatus; label: string; dotClass: string }> = [
  { status: 'ACTIVE', label: 'Viendo / Leyendo', dotClass: 'bg-accent' },
  { status: 'COMPLETED', label: 'Completado', dotClass: 'bg-jade' },
  { status: 'PLANNED', label: 'Planificado', dotClass: 'bg-sky-400' },
  { status: 'PAUSED', label: 'En pausa', dotClass: 'bg-gold' },
  { status: 'DROPPED', label: 'Abandonado', dotClass: 'bg-danger' },
];

export default function LibraryStatsView({ entries, onExploreCatalog }: LibraryStatsViewProps) {
  const stats = useMemo(() => computeLibraryStats(entries), [entries]);

  if (stats.totalEntries === 0) {
    return (
      <EmptyState
        icon={<BarChart3 className="size-7" aria-hidden="true" />}
        title="Sin estadísticas disponibles todavía"
        description="Añade Anime, Donghua o Manga a tu biblioteca para visualizar tus horas vistas, géneros favoritos y distribución de puntuaciones."
        actionLabel="Explorar catálogo"
        onAction={onExploreCatalog}
      />
    );
  }

  const watchTimeLabel = formatWatchTimeLabel(stats.watchTime);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-2xl border border-line bg-surface p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
            <span>Tiempo estimado visto</span>
            <Clock className="size-4 text-accent" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-ink">{watchTimeLabel}</p>
          <p className="mt-1 text-xs text-ink-muted">
            {stats.watchTime.totalHours.toLocaleString('es-ES')} horas acumuladas
            {stats.watchTime.hasEstimatedDuration
              ? ' · con respaldo estimado (24 min/ep · 90 min/película)'
              : ''}
          </p>
        </article>

        <article className="rounded-2xl border border-line bg-surface p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
            <span>Episodios y capítulos</span>
            <Tv className="size-4 text-jade" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-ink">
            {stats.totalEpisodesWatched.toLocaleString('es-ES')} eps
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {stats.totalChaptersRead.toLocaleString('es-ES')} capítulos de manga leídos
          </p>
        </article>

        <article className="rounded-2xl border border-line bg-surface p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
            <span>Puntuación media</span>
            <Star className="size-4 text-gold" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-ink">
            {stats.averageScore !== null ? `${stats.averageScore} / 10` : 'Sin notas'}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {stats.scoredCount} obra(s) puntuada(s) · {stats.favoritesCount} favorita(s)
          </p>
        </article>

        <article className="rounded-2xl border border-line bg-surface p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
            <span>Resumen general</span>
            <Film className="size-4 text-accent" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-ink">
            {stats.totalEntries} obras
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {stats.statusCounts.COMPLETED} completada(s) · {stats.statusCounts.ACTIVE} en curso
          </p>
        </article>
      </div>

      <section
        aria-label="Conteo por estado"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3 shadow-card"
      >
        {STATUS_PILLS.map((pill) => (
          <div
            key={pill.status}
            className="inline-flex items-center gap-2 rounded-full border border-line bg-elevated/60 px-3 py-1 text-xs"
          >
            <span className={`size-2 rounded-full ${pill.dotClass}`} aria-hidden="true" />
            <span className="text-ink-secondary">{pill.label}:</span>
            <strong className="tabular-nums text-ink">{stats.statusCounts[pill.status]}</strong>
          </div>
        ))}
      </section>

      <LibraryStatsCharts stats={stats} />
    </div>
  );
}
