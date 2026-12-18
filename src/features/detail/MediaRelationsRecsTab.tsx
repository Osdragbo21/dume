import { GitBranch, Sparkles } from 'lucide-react';
import { useMemo } from 'react';
import { PosterCard } from '@/components/media/PosterCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { QuickAddControl } from '@/features/discover/QuickAddControl';
import { isFamilyFriendlyMedia } from '@/lib/contentFilter';
import { formatCountLabel, getMediaDetailPath, getPreferredTitle } from '@/lib/media';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { TitleLanguage, TrackStatus } from '@/types/library';
import type { MediaItem, MediaSummary } from '@/types/media';
import { formatRelationType } from './detailHelpers';

export interface MediaRelationsRecsTabProps {
  media: MediaItem;
  titleLanguage: TitleLanguage;
  onQuickAdd: (
    summary: MediaSummary,
    status: Extract<TrackStatus, 'ACTIVE' | 'PLANNED'>,
    title: string,
  ) => void;
}

/**
 * Renders AniList relations and similar recommendations already included in `MediaItem`
 * (zero extra API requests).
 */
export function MediaRelationsRecsTab({
  media,
  titleLanguage,
  onQuickAdd,
}: MediaRelationsRecsTabProps) {
  const familyFriendly = usePreferencesStore((state) => state.familyFriendly);

  const relations = useMemo(() => {
    const raw = media.relations ?? [];
    const seen = new Set<string>();
    return raw.filter((rel) => {
      const compositeKey = `${rel.relationType}:${rel.media.key}`;
      if (rel.media.key === media.key || seen.has(compositeKey)) {
        return false;
      }
      if (familyFriendly && !isFamilyFriendlyMedia(rel.media)) {
        return false;
      }
      seen.add(compositeKey);
      return true;
    });
  }, [media.key, media.relations, familyFriendly]);

  const recommendations = useMemo(() => {
    const raw = media.recommendations ?? [];
    const seen = new Set<string>();
    return raw.filter((rec) => {
      if (rec.key === media.key || seen.has(rec.key)) {
        return false;
      }
      if (familyFriendly && !isFamilyFriendlyMedia(rec)) {
        return false;
      }
      seen.add(rec.key);
      return true;
    });
  }, [media.key, media.recommendations, familyFriendly]);

  if (relations.length === 0 && recommendations.length === 0) {
    return (
      <EmptyState
        icon={<Sparkles className="size-7" aria-hidden="true" />}
        title="Sin relaciones ni recomendaciones registradas"
        description="AniList aún no cuenta con obras relacionadas o sugerencias similares vinculadas a este título."
      />
    );
  }

  return (
    <div className="space-y-8">
      {relations.length > 0 ? (
        <section aria-labelledby="relations-heading" className="space-y-4">
          <div className="flex items-center gap-2">
            <GitBranch className="size-4 text-accent" aria-hidden="true" />
            <h2 id="relations-heading" className="text-lg font-bold tracking-tight text-ink">
              Obras relacionadas
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {relations.map((rel) => {
              const relatedTitle = getPreferredTitle(rel.media.titles, titleLanguage);
              const relationLabel = formatRelationType(rel.relationType);

              return (
                <PosterCard
                  key={`${rel.relationType}-${rel.media.key}`}
                  className="w-full"
                  title={relatedTitle}
                  subtitle={relationLabel}
                  category={rel.media.category}
                  score={rel.media.averageScore}
                  imageUrl={rel.media.coverImage.extraLarge || rel.media.coverImage.large}
                  to={getMediaDetailPath(rel.media.category, rel.media.anilistId)}
                  footerSlot={
                    <QuickAddControl
                      media={rel.media}
                      title={relatedTitle}
                      compact
                      onQuickAdd={onQuickAdd}
                    />
                  }
                />
              );
            })}
          </div>
        </section>
      ) : null}

      {recommendations.length > 0 ? (
        <section aria-labelledby="detail-recs-heading" className="space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-jade" aria-hidden="true" />
            <h2 id="detail-recs-heading" className="text-lg font-bold tracking-tight text-ink">
              Recomendaciones similares
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {recommendations.map((rec) => {
              const recTitle = getPreferredTitle(rec.titles, titleLanguage);

              return (
                <PosterCard
                  key={rec.key}
                  className="w-full"
                  title={recTitle}
                  subtitle={formatCountLabel(rec)}
                  category={rec.category}
                  score={rec.averageScore}
                  imageUrl={rec.coverImage.extraLarge || rec.coverImage.large}
                  to={getMediaDetailPath(rec.category, rec.anilistId)}
                  footerSlot={
                    <QuickAddControl media={rec} title={recTitle} compact onQuickAdd={onQuickAdd} />
                  }
                />
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
