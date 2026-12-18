import { BookOpen, Info, Languages, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useTranslatedText } from '@/hooks/useTranslatedText';
import { formatAiringCountdown } from '@/lib/date';
import { formatCountLabel, formatGenre, formatMediaFormat, formatReleaseStatus } from '@/lib/media';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { MediaItem, StreamingLink } from '@/types/media';
import { MediaCharactersSection } from './MediaCharactersSection';
import { MediaStudiosChips } from './MediaStudiosChips';
import { MediaThemesSection } from './MediaThemesSection';
import { MediaTrailerFacade } from './MediaTrailerFacade';
import { StreamingLinksSection } from './StreamingLinksSection';
import { formatOriginLabel, formatSeasonLabel } from './detailHelpers';

export interface MediaOverviewSectionProps {
  media: MediaItem;
  mediaTitle?: string;
  streamingLinks: readonly StreamingLink[];
  isEnrichingLinks?: boolean;
}

export function MediaOverviewSection({
  media,
  mediaTitle,
  streamingLinks,
  isEnrichingLinks = false,
}: MediaOverviewSectionProps) {
  const isManga = media.category === 'MANGA';
  const seasonLabel = formatSeasonLabel(media.season, media.seasonYear);
  const autoTranslateSynopsis = usePreferencesStore((state) => state.autoTranslateSynopsis);

  const {
    displayedText,
    isTranslated,
    isTranslating,
    isError,
    isRateLimit,
    canTranslate,
    toggleTranslation,
    retryTranslation,
  } = useTranslatedText({
    text: media.synopsis,
    cacheKey: media.key,
    autoTranslate: autoTranslateSynopsis,
  });

  const synopsisParagraphs = displayedText
    ? displayedText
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
        <div className="flex flex-wrap items-center justify-between gap-2">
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

          {canTranslate ? (
            <Button
              size="sm"
              variant="secondary"
              aria-pressed={isTranslated}
              disabled={isTranslating}
              leftIcon={
                isTranslating ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Languages className="size-3.5" aria-hidden="true" />
                )
              }
              onClick={toggleTranslation}
            >
              {isTranslating
                ? 'Traduciendo…'
                : isTranslated
                  ? 'Ver original'
                  : 'Traducir al español'}
            </Button>
          ) : null}
        </div>

        {isError ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/35 bg-warning-soft/50 px-3 py-2 text-xs text-ink"
          >
            <span>
              {isRateLimit
                ? 'Se alcanzó temporalmente el límite gratuito de traducción. Mostrando texto original.'
                : 'No pudimos traducir la sinopsis en este momento. Mostrando texto original.'}
            </span>
            <button
              type="button"
              onClick={retryTranslation}
              className="font-semibold text-accent hover:underline cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        ) : null}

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
                {formatGenre(genre)}
              </span>
            ))}
          </div>
        ) : null}

        {media.studios && media.studios.length > 0 ? (
          <div className="border-t border-line pt-4">
            <MediaStudiosChips studios={media.studios} />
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

      {media.trailer ? (
        <MediaTrailerFacade trailer={media.trailer} title={mediaTitle ?? media.titles.romaji} />
      ) : null}

      <StreamingLinksSection
        links={streamingLinks}
        category={media.category}
        mediaTitle={mediaTitle ?? media.titles.romaji}
        isEnriching={isEnrichingLinks}
      />

      {media.characters && media.characters.length > 0 ? (
        <MediaCharactersSection characters={media.characters} category={media.category} />
      ) : null}

      <MediaThemesSection malId={media.malId} category={media.category} />
    </div>
  );
}
