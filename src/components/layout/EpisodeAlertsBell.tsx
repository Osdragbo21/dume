import { Bell, CheckCheck, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useTrackedAiringStatus } from '@/hooks/useTrackedAiringStatus';
import { cn } from '@/lib/cn';
import { computePendingEpisodeAlerts, formatPendingAlertSummary } from '@/lib/episodeAlerts';
import { getMediaDetailPath, getPreferredTitle } from '@/lib/media';
import { useEpisodeAlertsStore } from '@/stores/useEpisodeAlertsStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';

export interface EpisodeAlertsBellProps {
  compactMobile?: boolean;
}

export function EpisodeAlertsBell({ compactMobile = false }: EpisodeAlertsBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();

  const { statusById } = useTrackedAiringStatus();
  const entriesMap = useLibraryStore((state) => state.entries);
  const dismissedEpisodes = useEpisodeAlertsStore((state) => state.dismissedEpisodes);
  const dismissAlert = useEpisodeAlertsStore((state) => state.dismissAlert);
  const dismissAllAlerts = useEpisodeAlertsStore((state) => state.dismissAllAlerts);
  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);

  const alerts = useMemo(
    () => computePendingEpisodeAlerts(entriesMap, statusById, dismissedEpisodes),
    [entriesMap, statusById, dismissedEpisodes],
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isOpen]);

  const count = alerts.length;

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={
          count > 0
            ? `Avisos de episodios nuevos (${count} pendientes)`
            : 'Avisos de episodios nuevos'
        }
        aria-expanded={isOpen}
        aria-controls={popoverId}
        title="Episodios nuevos"
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'relative inline-flex items-center justify-center rounded-xl text-ink-secondary hover:bg-muted-surface/70 hover:text-ink cursor-pointer transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          compactMobile ? 'min-h-11 min-w-11' : 'size-10',
          isOpen && 'bg-accent-soft text-accent',
        )}
      >
        <Bell className="size-4.5" aria-hidden="true" />
        {count > 0 ? (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold leading-4 text-on-accent tabular-nums"
          >
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <div
          id={popoverId}
          role="region"
          aria-label="Centro de avisos de episodios"
          className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-line bg-surface shadow-elevated"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="text-sm font-bold text-ink">Episodios nuevos</h2>
            {count > 0 ? (
              <button
                type="button"
                onClick={() => {
                  dismissAllAlerts(
                    alerts.map((alert) => ({
                      mediaKey: alert.entry.id,
                      latestReleasedEpisode: alert.latestReleasedEpisode,
                    })),
                  );
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-accent hover:bg-accent-soft cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                <span>Marcar avisos como leídos</span>
              </button>
            ) : null}
          </div>

          {count === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-ink-secondary">
              Estás al día. No tienes episodios nuevos pendientes.
            </p>
          ) : (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {alerts.map((alert) => {
                const { entry, latestReleasedEpisode } = alert;
                const title = getPreferredTitle(entry.snapshot.titles, titleLanguage);
                const cover =
                  entry.snapshot.coverImage.large || entry.snapshot.coverImage.extraLarge;
                const targetUrl = `${getMediaDetailPath(entry.category, entry.anilistId)}?tab=episodes`;

                return (
                  <li
                    key={entry.id}
                    className="flex items-center gap-2.5 px-3 py-2.5 hover:bg-elevated/60"
                  >
                    <Link
                      to={targetUrl}
                      onClick={() => setIsOpen(false)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {cover ? (
                        <img
                          src={cover}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-11 w-8 shrink-0 rounded-md object-cover"
                        />
                      ) : (
                        <div
                          className="h-11 w-8 shrink-0 rounded-md bg-elevated"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-ink">{title}</p>
                        <p className="mt-0.5 text-[11px] font-medium text-jade">
                          {formatPendingAlertSummary(alert)}
                        </p>
                      </div>
                    </Link>

                    <button
                      type="button"
                      aria-label={`Silenciar aviso de ${title}`}
                      title="Silenciar aviso"
                      onClick={() => dismissAlert(entry.id, latestReleasedEpisode)}
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
