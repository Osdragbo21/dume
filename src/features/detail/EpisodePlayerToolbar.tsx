import { CheckCircle2, ChevronLeft, ChevronRight, Link2, Shield, ShieldCheck } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import type {
  ExternalProviderInfo,
  ExternalSourceKind,
  ExternalSourceLanguage,
  ExternalVideoSource,
} from '@/types/externalSource';
import {
  type EpisodeBounds,
  buildSourceSelectionKey,
  isDirectVideoSourceKind,
  resolveJumpEpisodeNumber,
} from './externalPlayerHelpers';

export interface EpisodePlayerToolbarProps {
  providers: readonly ExternalProviderInfo[];
  activeProvider: string;
  onSelectProvider: (providerId: string) => void;
  availableLanguages: readonly ExternalSourceLanguage[];
  effectiveLanguage: ExternalSourceLanguage;
  onSelectLanguage: (language: ExternalSourceLanguage) => void;
  filteredSources: readonly ExternalVideoSource[];
  activeSourceKey: string | null;
  activeSourceKind: ExternalSourceKind | null;
  activeServerName?: string | null;
  onSelectSourceKey: (key: string) => void;
  embedSandboxEnabled: boolean;
  onToggleEmbedSandbox: () => void;
  activeEpisode: number;
  prevEpisode: number | null;
  nextEpisode: number | null;
  episodeBounds: EpisodeBounds;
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
  activeSourceKind,
  activeServerName = null,
  onSelectSourceKey,
  embedSandboxEnabled,
  onToggleEmbedSandbox,
  activeEpisode,
  prevEpisode,
  nextEpisode,
  episodeBounds,
  onSelectEpisode,
  isWatched,
  onMarkWatched,
  isMatchPickerOpen,
  onToggleMatchPicker,
  linkedTitle,
}: EpisodePlayerToolbarProps) {
  const [episodeJumpInput, setEpisodeJumpInput] = useState('');

  const canJumpEpisode =
    episodeBounds.numbers.length > 1 ||
    episodeBounds.max === null ||
    episodeBounds.max > episodeBounds.min;

  const handleEpisodeJumpSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number.parseInt(episodeJumpInput.trim(), 10);
    const resolved = resolveJumpEpisodeNumber(parsed, episodeBounds);
    if (resolved !== null) {
      onSelectEpisode(resolved);
      setEpisodeJumpInput('');
    }
  };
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
              const isDirect = isDirectVideoSourceKind(source.kind);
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
                  {isDirect ? (
                    <span className="rounded-md bg-jade-soft px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                      Directo
                    </span>
                  ) : null}
                  <span className="text-[10px] uppercase opacity-75">{source.kind}</span>
                </button>
              );
            })}
          </div>

          {activeSourceKind === 'embed' ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={embedSandboxEnabled}
                onClick={onToggleEmbedSandbox}
                className={cn(
                  'inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  embedSandboxEnabled
                    ? 'border-jade bg-jade-soft text-jade'
                    : 'border-line bg-elevated text-ink-secondary hover:border-line-strong hover:text-ink',
                )}
              >
                {embedSandboxEnabled ? (
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                ) : (
                  <Shield className="size-3.5" aria-hidden="true" />
                )}
                <span>
                  {activeServerName ? `Anti-popups · ${activeServerName}` : 'Anti-popups'}
                </span>
              </button>
              {embedSandboxEnabled ? (
                <span className="text-[11px] text-ink-muted">
                  Si el servidor no carga, desactiva Anti-popups
                </span>
              ) : null}
            </div>
          ) : null}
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
          {canJumpEpisode ? (
            <form
              onSubmit={handleEpisodeJumpSubmit}
              className="inline-flex items-center gap-1 rounded-xl border border-line bg-elevated p-0.5"
            >
              <input
                type="number"
                inputMode="numeric"
                min={episodeBounds.min}
                max={episodeBounds.max ?? undefined}
                value={episodeJumpInput}
                onChange={(event) => setEpisodeJumpInput(event.target.value)}
                aria-label="Ir al ep. #"
                placeholder="Ir al ep. #"
                className="h-8 w-22 rounded-lg bg-transparent px-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none tabular-nums"
              />
              <Button type="submit" size="sm" variant="ghost" className="min-h-8 px-2.5">
                Ir
              </Button>
            </form>
          ) : null}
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
