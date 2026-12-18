import { Monitor, Moon, Sun } from 'lucide-react';
import { NavLink } from 'react-router';
import { cn } from '@/lib/cn';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { ThemePreference } from '@/types/library';
import { AccountNavButton } from './AccountNavButton';
import { DumeMark } from './DumeMark';
import { EpisodeAlertsBell } from './EpisodeAlertsBell';
import { MOBILE_PRIMARY_NAV, MOBILE_SECONDARY_NAV } from './navItems';

const THEME_LABELS: Record<ThemePreference, string> = {
  dark: 'Tema oscuro',
  light: 'Tema claro',
  system: 'Tema del sistema',
};

function MobileThemeIcon({ theme }: { theme: ThemePreference }) {
  if (theme === 'dark') return <Moon className="size-4.5" aria-hidden="true" />;
  if (theme === 'light') return <Sun className="size-4.5" aria-hidden="true" />;
  return <Monitor className="size-4.5" aria-hidden="true" />;
}

/** Compact top header on mobile/tablet with Dume brand, secondary routes, and theme switch. */
export function MobileHeader() {
  const theme = usePreferencesStore((state) => state.theme);
  const cycleTheme = usePreferencesStore((state) => state.cycleTheme);

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-overlay px-4 py-2.5 backdrop-blur-md lg:hidden">
      <NavLink
        to="/"
        className="flex min-h-11 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <DumeMark className="size-8 rounded-lg text-sm" />
        <span className="font-display text-base font-bold tracking-tight text-ink">Dume</span>
      </NavLink>

      <div className="flex items-center gap-1">
        {MOBILE_SECONDARY_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              aria-label={item.label}
              title={item.label}
              className={({ isActive }) =>
                cn(
                  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  isActive
                    ? 'bg-accent-soft text-accent'
                    : 'text-ink-secondary hover:bg-muted-surface hover:text-ink',
                )
              }
            >
              <Icon className="size-4.5" aria-hidden="true" />
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={cycleTheme}
          aria-label={`Cambiar tema (${THEME_LABELS[theme]})`}
          title={THEME_LABELS[theme]}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-ink-secondary hover:bg-muted-surface hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <MobileThemeIcon theme={theme} />
        </button>

        <EpisodeAlertsBell compactMobile />

        <AccountNavButton compactMobile />
      </div>
    </header>
  );
}

/** Fixed bottom navigation bar on mobile/tablet with 5 core destinations. */
export function MobileBottomNav() {
  return (
    <nav
      aria-label="Navegación inferior"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-overlay backdrop-blur-lg lg:hidden pb-[max(0.375rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto grid max-w-xl grid-cols-5 gap-0.5 px-1 pt-1.5 pb-1">
        {MOBILE_PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1 text-[10px] sm:text-[11px] font-medium leading-tight transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  isActive ? 'text-accent' : 'text-ink-secondary hover:text-ink',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn('size-5 shrink-0 transition-transform', isActive && 'scale-105')}
                    aria-hidden="true"
                  />
                  <span className="whitespace-nowrap text-center leading-none">
                    {item.shortLabel}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
