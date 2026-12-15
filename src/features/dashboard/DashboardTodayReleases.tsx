import { CalendarClock } from 'lucide-react';
import { Link } from 'react-router';
import { SplitMediaCard } from '@/components/media/SplitMediaCard';
import { formatAiringCountdown, formatLocalTime } from '@/lib/date';
import { formatMediaFormat, getMediaDetailPath, getPreferredTitle } from '@/lib/media';
import type { LibraryEntry, TitleLanguage } from '@/types/library';

export interface DashboardTodayReleasesProps {
  todayReleases: readonly LibraryEntry[];
  titleLanguage: TitleLanguage;
  onQuickIncrement: (entry: LibraryEntry, title: string) => void;
}

export function DashboardTodayReleases({
  todayReleases,
  titleLanguage,
  onQuickIncrement,
}: DashboardTodayReleasesProps) {
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
            Estrenos de hoy de tu biblioteca
          </h2>
          <p className="text-xs text-ink-secondary sm:text-sm">
            Títulos que sigues y emiten episodio hoy en tu zona horaria local.
          </p>
        </div>
        <Link
          to="/estrenos"
          className="text-sm font-semibold text-accent hover:text-accent-hover transition-colors"
        >
          Calendario &gt;
        </Link>
      </div>

      {todayReleases.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {todayReleases.map((entry) => {
            const title = getPreferredTitle(entry.snapshot.titles, titleLanguage);
            const nextAiring = entry.snapshot.nextAiring;
            if (!nextAiring) {
              return null;
            }
            return (
              <SplitMediaCard
                key={entry.id}
                category={entry.category}
                title={title}
                studio={formatMediaFormat(entry.snapshot.format)}
                airingLabel={`Episodio ${nextAiring.episode} · Hoy ${formatLocalTime(nextAiring.airingAt)}`}
                countdown={formatAiringCountdown(nextAiring.airingAt)}
                sourceLabel={`Tu progreso: ${entry.progress}`}
                score={entry.snapshot.averageScore}
                synopsis={entry.snapshot.genres.slice(0, 3).join(' · ') || 'En tu biblioteca'}
                genres={entry.snapshot.genres}
                imageUrl={entry.snapshot.coverImage.extraLarge || entry.snapshot.coverImage.large}
                to={getMediaDetailPath(entry.category, entry.anilistId)}
                onQuickAdd={() => onQuickIncrement(entry, title)}
              />
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <CalendarClock className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">
                Sin estrenos programados para hoy en tu biblioteca
              </p>
              <p className="text-xs text-ink-secondary">
                Consulta los próximos lanzamientos semanales en la sección de Estrenos.
              </p>
            </div>
          </div>
          <Link
            to="/estrenos"
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-elevated px-3.5 text-xs font-semibold text-ink hover:border-accent/50 transition-colors"
          >
            Ver calendario
          </Link>
        </div>
      )}
    </section>
  );
}
