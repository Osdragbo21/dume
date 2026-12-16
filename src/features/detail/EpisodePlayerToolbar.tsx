import { CheckCircle2, ChevronLeft, ChevronRight, Link2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import type {
  ExternalProviderInfo,
  ExternalSourceLanguage,
  ExternalVideoSource,
} from '@/types/externalSource';
import { buildSourceSelectionKey } from './externalPlayerHelpers';

export interface EpisodePlayerToolbarProps {
  providers: readonly ExternalProviderInfo[];
  activeProvider: string;
  onSelectProvider: (providerId: string) => void;
  availableLanguages: readonly ExternalSourceLanguage[];
  effectiveLanguage: ExternalSourceLanguage;
  onSelectLanguage: (language: ExternalSourceLanguage) => void;
  filteredSources: readonly ExternalVideoSource[];
  activeSourceKey: string | null;
  onSelectSourceKey: (key: string) => void;
  activeEpisode: number;
  prevEpisode: number | null;
  nextEpisode: number | null;
  onSelectEpisode: (episodeNumber: number) => void;
  isWatched: boolean;
  onMarkWatched: (episodeNumber: number) => void;
  isMatchPickerOpen: boolean;
  onToggleMatchPicker: () => void;
  linkedTitle: string | null;
}

export function EpisodePlayerToolbar({
  providers,
  activeProvider,
  onSelectProvider,
  availableLanguages,
  effectiveLanguage,
  onSelectLanguage,
  filteredSources,
  activeSourceKey,
  onSelectSourceKey,
  activeEpisode,
  prevEpisode,
  nextEpisode,
  onSelectEpisode,
  isWatched,
  onMarkWatched,
  isMatchPickerOpen,
  onToggleMatchPicker,
  linkedTitle,
}: EpisodePlayerToolbarProps) {
  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Proveedor">
          {providers.map((provider) => {
            const selected = provider.id === activeProvider;
            return (
              <Button
                key={provider.id}
                size="sm"
                variant={selected ? 'primary' : 'secondary'}
                aria-pressed={selected}
                onClick={() => onSelectProvider(provider.id)}
              >
                {provider.name}
              </Button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={isMatchPickerOpen}
            leftIcon={<Link2 className="size-3.5" aria-hidden="true" />}
            onClick={onToggleMatchPicker}
          >
            Cambiar serie vinculada
          </Button>
        </div>
      </div>

      {linkedTitle ? (
        <p className="text-xs text-ink-muted">
          Serie vinculada: <span className="font-medium text-ink-secondary">{linkedTitle}</span>
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {availableLanguages.length > 0 ? (
            <div className="inline-flex rounded-xl border border-line bg-elevated p-0.5">
              {(['SUB', 'DUB'] as const).map((lang) => {
                const supported = availableLanguages.includes(lang);
                const selected = effectiveLanguage === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    disabled={!supported}
                    aria-pressed={selected}
                    onClick={() => onSelectLanguage(lang)}
                    className={cn(
                      'min-h-8 rounded-lg px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                      selected
                        ? 'bg-accent text-on-accent'
                        : supported
                          ? 'text-ink-secondary hover:text-ink cursor-pointer'
                          : 'text-ink-muted/50 cursor-not-allowed',
                    )}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          ) : null}

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Servidores disponibles"
          >
            {filteredSources.map((source) => {
              const key = buildSourceSelectionKey(source);
              const selected = key === activeSourceKey;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectSourceKey(key)}
                  className={cn(
                    'inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    selected
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-elevated text-ink-secondary hover:border-line-strong hover:text-ink',
                  )}
                >
                  <span>{source.server}</span>
                  <span className="text-[10px] uppercase opacity-75">{source.kind}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={prevEpisode === null}
            leftIcon={<ChevronLeft className="size-4" aria-hidden="true" />}
            onClick={() => {
              if (prevEpisode !== null) {
                onSelectEpisode(prevEpisode);
              }
            }}
          >
            Anterior
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={nextEpisode === null}
            rightIcon={<ChevronRight className="size-4" aria-hidden="true" />}
            onClick={() => {
              if (nextEpisode !== null) {
                onSelectEpisode(nextEpisode);
              }
            }}
          >
            Siguiente
          </Button>
          <Button
            size="sm"
            variant={isWatched ? 'secondary' : 'primary'}
            leftIcon={<CheckCircle2 className="size-3.5" aria-hidden="true" />}
            onClick={() => onMarkWatched(activeEpisode)}
          >
            {isWatched ? `E${activeEpisode} visto` : `Marcar E${activeEpisode} como visto`}
          </Button>
        </div>
      </div>
    </div>
  );
}
