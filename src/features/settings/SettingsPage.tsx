import {
  Check,
  EyeOff,
  Languages,
  LayoutGrid,
  List,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, CategoryBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { LibraryViewMode, ThemePreference, TitleLanguage } from '@/types/library';
import { BackupSection } from './BackupSection';
import { CloudAccountSection } from './CloudAccountSection';
import { ExternalSourceSection } from './ExternalSourceSection';

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  label: string;
  description: string;
  icon: typeof Moon;
}> = [
  {
    value: 'dark',
    label: 'Oscuro',
    description: 'Abismo marino y azul cristalino sobre bosque nocturno.',
    icon: Moon,
  },
  {
    value: 'light',
    label: 'Claro',
    description: 'Cielo luminoso y superficies de porcelana nítida.',
    icon: Sun,
  },
  {
    value: 'system',
    label: 'Sistema',
    description: 'Sigue la preferencia de tu dispositivo.',
    icon: Monitor,
  },
];

const LANGUAGE_OPTIONS: ReadonlyArray<{ value: TitleLanguage; label: string }> = [
  { value: 'romaji', label: 'Romaji' },
  { value: 'english', label: 'Inglés' },
  { value: 'native', label: 'Nativo' },
];

const VIEW_OPTIONS: ReadonlyArray<{
  value: LibraryViewMode;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { value: 'grid', label: 'Cuadrícula', icon: LayoutGrid },
  { value: 'list', label: 'Lista', icon: List },
];

export default function SettingsPage() {
  const theme = usePreferencesStore((state) => state.theme);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);
  const setTitleLanguage = usePreferencesStore((state) => state.setTitleLanguage);
  const hideEpisodeSpoilers = usePreferencesStore((state) => state.hideEpisodeSpoilers);
  const setHideEpisodeSpoilers = usePreferencesStore((state) => state.setHideEpisodeSpoilers);
  const defaultLibraryView = usePreferencesStore((state) => state.defaultLibraryView);
  const setDefaultLibraryView = usePreferencesStore((state) => state.setDefaultLibraryView);
  const autoTranslateSynopsis = usePreferencesStore((state) => state.autoTranslateSynopsis);
  const setAutoTranslateSynopsis = usePreferencesStore((state) => state.setAutoTranslateSynopsis);
  const familyFriendly = usePreferencesStore((state) => state.familyFriendly);
  const setFamilyFriendly = usePreferencesStore((state) => state.setFamilyFriendly);

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        title="Ajustes"
        subtitle="Personaliza la atmósfera cristalina de Dume y tus preferencias de lectura y visualización."
        badge={<Badge variant="jade">Fantasía Cristalina</Badge>}
      />

      {/* Apariencia */}
      <section className="space-y-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-ink">Apariencia</h2>
            <p className="text-sm text-ink-secondary">
              El tema seleccionado se guarda al instante y se aplica antes del primer renderizado.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <CategoryBadge category="ANIME" />
            <CategoryBadge category="DONGHUA" />
            <CategoryBadge category="MANGA" />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const selected = theme === option.value;

            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setTheme(option.value)}
                aria-pressed={selected}
                className={cn(
                  'flex min-h-11 flex-col items-start gap-2 rounded-2xl border p-4 text-left cursor-pointer transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  selected
                    ? 'border-accent bg-accent-soft/50'
                    : 'border-line bg-elevated hover:border-line-strong',
                )}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="inline-flex size-9 items-center justify-center rounded-xl bg-surface text-accent border border-line">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  {selected ? <Check className="size-4 text-accent" aria-hidden="true" /> : null}
                </div>
                <div>
                  <p className="text-sm font-semibold text-ink">{option.label}</p>
                  <p className="mt-0.5 text-xs text-ink-secondary">{option.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Preferencias de contenido */}
      <section className="space-y-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        <h2 className="text-lg font-semibold text-ink">Preferencias de biblioteca</h2>

        <div className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-ink">Idioma de títulos</p>
            <p className="text-xs text-ink-secondary">
              Con respaldo automático si una obra no incluye el idioma elegido.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {LANGUAGE_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                size="sm"
                variant={titleLanguage === opt.value ? 'primary' : 'secondary'}
                onClick={() => setTitleLanguage(opt.value)}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <EyeOff className="mt-0.5 size-4 shrink-0 text-jade" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium text-ink">Protección contra spoilers</p>
              <p className="text-xs text-ink-secondary">
                Oculta resúmenes de episodios superiores a tu progreso actual.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant={hideEpisodeSpoilers ? 'primary' : 'secondary'}
            aria-pressed={hideEpisodeSpoilers}
            onClick={() => setHideEpisodeSpoilers(!hideEpisodeSpoilers)}
          >
            {hideEpisodeSpoilers ? 'Activada' : 'Desactivada'}
          </Button>
        </div>

        <div className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Languages className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium text-ink">Traducir sinopsis automáticamente</p>
              <p className="text-xs text-ink-secondary">
                Traduce al español las sinopsis de obras y episodios al abrirlos (caché de 30 días).
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant={autoTranslateSynopsis ? 'primary' : 'secondary'}
            aria-pressed={autoTranslateSynopsis}
            onClick={() => setAutoTranslateSynopsis(!autoTranslateSynopsis)}
          >
            {autoTranslateSynopsis ? 'Activada' : 'Desactivada'}
          </Button>
        </div>

        <div className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-jade" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium text-ink">Modo Family Friendly</p>
              <p className="text-xs text-ink-secondary">
                Oculta obras etiquetadas como Ecchi o Hentai y contenido adulto en búsquedas,
                Inicio, Próxima Temporada, recomendaciones y búsqueda rápida.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant={familyFriendly ? 'primary' : 'secondary'}
            aria-pressed={familyFriendly}
            onClick={() => setFamilyFriendly(!familyFriendly)}
          >
            {familyFriendly ? 'Activado' : 'Desactivado'}
          </Button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-ink">Vista predeterminada</p>
            <p className="text-xs text-ink-secondary">Modo inicial al abrir Mi Biblioteca.</p>
          </div>
          <div className="flex gap-2">
            {VIEW_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <Button
                  key={opt.value}
                  size="sm"
                  variant={defaultLibraryView === opt.value ? 'primary' : 'secondary'}
                  leftIcon={<Icon className="size-3.5" aria-hidden="true" />}
                  onClick={() => setDefaultLibraryView(opt.value)}
                >
                  {opt.label}
                </Button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Proveedor de video externo */}
      <ExternalSourceSection />

      {/* Cuenta y Nube */}
      <CloudAccountSection />

      {/* Respaldo JSON */}
      <BackupSection />
    </PageContainer>
  );
}
