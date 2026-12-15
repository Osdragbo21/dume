import { BookOpen, Info } from 'lucide-react';
import { formatAiringCountdown } from '@/lib/date';
import { formatCountLabel, formatMediaFormat, formatReleaseStatus } from '@/lib/media';
import type { MediaItem, StreamingLink } from '@/types/media';
import { StreamingLinksSection } from './StreamingLinksSection';
import { formatOriginLabel, formatSeasonLabel } from './detailHelpers';

export interface MediaOverviewSectionProps {
  media: MediaItem;
  streamingLinks: readonly StreamingLink[];
  isEnrichingLinks?: boolean;
}

export function MediaOverviewSection({
  media,
  streamingLinks,
  isEnrichingLinks = false,
}: MediaOverviewSectionProps) {
  const isManga = media.category === 'MANGA';
  const seasonLabel = formatSeasonLabel(media.season, media.seasonYear);
  const synopsisParagraphs = media.synopsis
    ? media.synopsis
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
    : [];

  const facts: Array<{ label: string; value: string }> = isManga
    ? [
        { label: 'Formato', value: formatMediaFormat(media.format) },
        { label: 'Estado de publicación', value: formatReleaseStatus(media.releaseStatus) },
        { label: 'Capítulos', value: formatCountLabel(media) },
        {
          label: 'Volúmenes',
          value:
            media.totalVolumes !== null ? `${media.totalVolumes} vols` : 'Volúmenes por confirmar',
        },
        { label: 'Origen', value: formatOriginLabel(media.countryOfOrigin, media.category) },
      ]
    : [
        { label: 'Formato', value: formatMediaFormat(media.format) },
        { label: 'Estado de emisión', value: formatReleaseStatus(media.releaseStatus) },
        { label: 'Episodios', value: formatCountLabel(media) },
        { label: 'Temporada', value: seasonLabel ?? 'Sin temporada' },
        { label: 'Origen', value: formatOriginLabel(media.countryOfOrigin, media.category) },
        ...(media.nextAiring
          ? [
              {
                label: 'Próximo episodio',
                value: `Ep. ${media.nextAiring.episode} (${formatAiringCountdown(media.nextAiring.airingAt)})`,
              },
            ]
          : []),
      ];

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-card">
        <div className="flex items-center gap-2">
          {isManga ? (
            <BookOpen className="size-4 text-gold" aria-hidden="true" />
          ) : (
            <Info className="size-4 text-accent" aria-hidden="true" />
          )}
          <h2 className="text-base font-bold text-ink">
            {isManga ? 'Sinopsis e información editorial' : 'Sinopsis'}
          </h2>
        </div>

        {synopsisParagraphs.length > 0 ? (
          <div className="space-y-2.5 text-sm leading-relaxed text-ink-secondary">
            {synopsisParagraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink-muted">Sin sinopsis disponible.</p>
        )}

        {media.genres.length > 0 ? (
          <div className="flex flex-wrap gap-2 pt-2">
            {media.genres.map((genre) => (
              <span
                key={genre}
                className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent"
              >
                {genre}
              </span>
            ))}
          </div>
        ) : null}
      </section>

      <section aria-label="Ficha técnica" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {facts.map((fact) => (
          <div
            key={fact.label}
            className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-xs"
          >
            <p className="text-xs font-medium text-ink-muted">{fact.label}</p>
            <p className="mt-1 text-sm font-semibold text-ink">{fact.value}</p>
          </div>
        ))}
      </section>

      <StreamingLinksSection
        links={streamingLinks}
        category={media.category}
        isEnriching={isEnrichingLinks}
      />
    </div>
  );
}
