import { Eye, Languages, Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useTranslatedText } from '@/hooks/useTranslatedText';
import { usePreferencesStore } from '@/stores/usePreferencesStore';

export interface EpisodeSynopsisBodyProps {
  synopsis: string;
  isSpoilerGuarded: boolean;
  isLoadingSynopsis: boolean;
  hasDetailedSynopsis: boolean;
  onRevealSpoiler: () => void;
}

/**
 * Renders episode synopsis body with spoiler protection and optional on-demand translation.
 * Automatic translation stays strictly disabled while protected by the anti-spoiler shield.
 */
export function EpisodeSynopsisBody({
  synopsis,
  isSpoilerGuarded,
  isLoadingSynopsis,
  hasDetailedSynopsis,
  onRevealSpoiler,
}: EpisodeSynopsisBodyProps) {
  const autoTranslateSynopsis = usePreferencesStore((state) => state.autoTranslateSynopsis);
  const canUseTranslation = !isSpoilerGuarded && !isLoadingSynopsis && synopsis.trim().length > 0;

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
    text: synopsis,
    autoTranslate: canUseTranslation && autoTranslateSynopsis,
    enabled: canUseTranslation,
  });

  if (isLoadingSynopsis) {
    return (
      <div aria-label="Cargando sinopsis del episodio" className="space-y-2 py-1">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-5/6" />
        <Skeleton className="h-3 w-2/3" />
      </div>
    );
  }

  if (!hasDetailedSynopsis && !synopsis) {
    return (
      <p className="text-xs italic leading-relaxed text-ink-muted">
        Sinopsis detallada no disponible para este episodio.
      </p>
    );
  }

  if (isSpoilerGuarded) {
    return (
      <div className="space-y-2 rounded-xl border border-line bg-surface/80 p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-gold">
          <ShieldAlert className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Resumen oculto (anti-spoilers)</span>
        </div>
        <p
          aria-hidden="true"
          className="line-clamp-2 select-none text-xs text-ink-muted blur-[4px]"
        >
          {synopsis || 'Contenido del episodio protegido contra spoilers.'}
        </p>
        <Button
          size="sm"
          variant="secondary"
          leftIcon={<Eye className="size-3.5" aria-hidden="true" />}
          onClick={onRevealSpoiler}
        >
          Revelar sinopsis
        </Button>
      </div>
    );
  }

  if (!synopsis) {
    return (
      <p className="text-xs leading-relaxed text-ink-secondary">
        Sin sinopsis disponible en MyAnimeList para este episodio.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs leading-relaxed text-ink-secondary">{displayedText}</p>

      {canTranslate ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={isTranslated}
            disabled={isTranslating}
            onClick={toggleTranslation}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line bg-elevated px-2.5 py-1 text-[11px] font-semibold text-ink-secondary hover:border-accent/45 hover:text-accent disabled:opacity-60 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {isTranslating ? (
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            ) : (
              <Languages className="size-3" aria-hidden="true" />
            )}
            <span>
              {isTranslating
                ? 'Traduciendo…'
                : isTranslated
                  ? 'Ver original'
                  : 'Traducir al español'}
            </span>
          </button>

          {isError ? (
            <button
              type="button"
              onClick={retryTranslation}
              className="text-[11px] font-medium text-warning hover:underline cursor-pointer"
            >
              {isRateLimit ? 'Límite de traducción · Reintentar' : 'Error al traducir · Reintentar'}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
