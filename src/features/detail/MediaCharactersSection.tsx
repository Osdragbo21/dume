import { Users } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import type { MediaCategory, MediaCharacter, MediaCharacterRole } from '@/types/media';

export interface MediaCharactersSectionProps {
  characters: readonly MediaCharacter[];
  category: MediaCategory;
}

const ROLE_LABELS: Record<MediaCharacterRole, string> = {
  MAIN: 'Principal',
  SUPPORTING: 'Secundario',
  BACKGROUND: 'Fondo',
};

function formatVoiceLanguage(language: string | null): string | null {
  if (!language) {
    return null;
  }
  const lower = language.trim().toLowerCase();
  if (lower.includes('japanese')) {
    return 'Japonés';
  }
  if (lower.includes('chinese') || lower.includes('mandarin')) {
    return 'Chino';
  }
  if (lower.includes('spanish')) {
    return 'Español';
  }
  if (lower.includes('english')) {
    return 'Inglés';
  }
  return language.trim();
}

export function MediaCharactersSection({ characters, category }: MediaCharactersSectionProps) {
  if (characters.length === 0) {
    return null;
  }

  const showVoiceActors = category !== 'MANGA';

  return (
    <section
      aria-labelledby="detail-characters-heading"
      className="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-card"
    >
      <div className="flex items-center gap-2">
        <Users className="size-4 text-jade" aria-hidden="true" />
        <h2 id="detail-characters-heading" className="text-base font-bold text-ink">
          {showVoiceActors ? 'Personajes y reparto' : 'Personajes'}
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {characters.map((character) => {
          const voiceActor = showVoiceActors ? character.voiceActor : null;
          const voiceLanguage = formatVoiceLanguage(voiceActor?.language ?? null);

          return (
            <article
              key={character.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-line bg-elevated p-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                {character.image ? (
                  <img
                    src={character.image}
                    alt={character.name}
                    loading="lazy"
                    className="size-12 shrink-0 rounded-lg object-cover bg-surface"
                  />
                ) : (
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-surface text-xs font-bold text-ink-muted">
                    {character.name.slice(0, 2).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ink">{character.name}</p>
                  <div className="mt-1">
                    <Badge variant={character.role === 'MAIN' ? 'jade' : 'default'}>
                      {ROLE_LABELS[character.role]}
                    </Badge>
                  </div>
                </div>
              </div>

              {voiceActor ? (
                <div className="flex min-w-0 items-center gap-2 text-right">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink-secondary">
                      {voiceActor.name}
                    </p>
                    {voiceLanguage ? (
                      <p className="text-[11px] text-ink-muted">{voiceLanguage}</p>
                    ) : null}
                  </div>
                  {voiceActor.image ? (
                    <img
                      src={voiceActor.image}
                      alt={voiceActor.name}
                      loading="lazy"
                      className="size-11 shrink-0 rounded-lg object-cover bg-surface"
                    />
                  ) : null}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
