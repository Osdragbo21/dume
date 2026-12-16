import { ArrowLeft, CalendarClock, Star } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Badge, CategoryBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatAiringCountdown } from '@/lib/date';
import {
  formatCountLabel,
  formatMediaFormat,
  formatReleaseStatus,
  getPreferredTitle,
} from '@/lib/media';
import type { TitleLanguage } from '@/types/library';
import type { MediaItem } from '@/types/media';
import { buildAccentGlowStyle, formatSeasonLabel } from './detailHelpers';

export interface MediaDetailHeroProps {
  media: MediaItem;
  titleLanguage: TitleLanguage;
}

export function MediaDetailHero({ media, titleLanguage }: MediaDetailHeroProps) {
  const navigate = useNavigate();
  const title = getPreferredTitle(media.titles, titleLanguage);
  const secondaryTitle =
    media.titles.native && media.titles.native !== title
      ? media.titles.native
      : media.titles.romaji !== title
        ? media.titles.romaji
        : null;

  const backdropUrl = media.bannerImage || media.coverImage.extraLarge || media.coverImage.large;
  const posterUrl = media.coverImage.extraLarge || media.coverImage.large;
  const seasonLabel = formatSeasonLabel(media.season, media.seasonYear);
  const accentGlowStyle = buildAccentGlowStyle(media.coverImage.accentColor);

  return (
    <header className="relative isolate overflow-hidden border-b border-line bg-surface">
      {backdropUrl ? (
        <img
          src={backdropUrl}
          alt=""
          aria-hidden="true"
          decoding="async"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-30"
        />
      ) : null}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={accentGlowStyle}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-canvas via-canvas/78 to-canvas/45"
      />

      <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4 pt-5 pb-8 sm:px-6 lg:px-8 lg:pt-24 lg:pb-10">
        <div className="mb-5">
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<ArrowLeft className="size-4" aria-hidden="true" />}
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate('/descubrir');
              }
            }}
          >
            Volver
          </Button>
        </div>

        <div className="grid gap-6 md:grid-cols-[196px_1fr] md:items-end lg:grid-cols-[224px_1fr] lg:gap-8">
          <div className="aspect-[2/3] w-44 overflow-hidden rounded-2xl border border-line-strong bg-elevated shadow-elevated md:w-full">
            {posterUrl ? (
              <img
                src={posterUrl}
                alt={title}
                decoding="async"
                fetchPriority="high"
                className="h-full w-full object-cover"
              />
            ) : null}
          </div>

          <div className="min-w-0 space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <CategoryBadge category={media.category} />
              <Badge variant="default">{formatMediaFormat(media.format)}</Badge>
              <Badge variant={media.releaseStatus === 'RELEASING' ? 'jade' : 'default'}>
                {formatReleaseStatus(media.releaseStatus)}
              </Badge>
              {media.averageScore !== null ? (
                <Badge variant="gold">
                  <Star className="size-3.5 fill-current" aria-hidden="true" />
                  {media.averageScore}%
                </Badge>
              ) : null}
            </div>

            <div className="space-y-1">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
                {title}
              </h1>
              {secondaryTitle ? (
                <p className="text-sm font-medium text-ink-secondary">{secondaryTitle}</p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-ink-secondary sm:text-sm">
              <span>{formatCountLabel(media)}</span>
              {media.category === 'MANGA' && media.totalVolumes !== null ? (
                <span>{media.totalVolumes} volúmenes</span>
              ) : null}
              {seasonLabel ? <span>{seasonLabel}</span> : null}
              {media.nextAiring ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-jade/35 bg-jade-soft px-3 py-0.5 text-xs font-semibold text-jade">
                  <CalendarClock className="size-3.5" aria-hidden="true" />
                  Ep. {media.nextAiring.episode} ·{' '}
                  {formatAiringCountdown(media.nextAiring.airingAt)}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
