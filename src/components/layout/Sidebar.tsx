import { motion } from 'framer-motion';
import { Monitor, Moon, PanelLeftClose, PanelLeftOpen, Sun } from 'lucide-react';
import { NavLink } from 'react-router';
import { cn } from '@/lib/cn';
import { pillSpring } from '@/lib/motion';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { ThemePreference } from '@/types/library';
import { NAV_ITEMS } from './navItems';

const THEME_LABELS: Record<ThemePreference, string> = {
  dark: 'Tema oscuro',
  light: 'Tema claro',
  system: 'Tema del sistema',
};

function ThemeIcon({ theme }: { theme: ThemePreference }) {
  if (theme === 'dark') return <Moon className="size-4 shrink-0" aria-hidden="true" />;
  if (theme === 'light') return <Sun className="size-4 shrink-0" aria-hidden="true" />;
  return <Monitor className="size-4 shrink-0" aria-hidden="true" />;
}

/** Brand monogram shared between desktop sidebar and mobile header. */
export function DumeMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent border border-accent/25 font-display text-base font-extrabold tracking-tight',
        className,
      )}
      aria-hidden="true"
    >
      D
    </div>
  );
}

export function Sidebar() {
  const sidebarCollapsed = usePreferencesStore((state) => state.sidebarCollapsed);
  const toggleSidebarCollapsed = usePreferencesStore((state) => state.toggleSidebarCollapsed);
  const theme = usePreferencesStore((state) => state.theme);
  const cycleTheme = usePreferencesStore((state) => state.cycleTheme);

  return (
    <aside
      aria-label="Navegación principal"
      className={cn(
        'hidden lg:flex lg:flex-col lg:shrink-0 sticky top-0 h-dvh border-r border-line bg-surface/90 backdrop-blur-md transition-[width] duration-200',
        sidebarCollapsed ? 'w-20' : 'w-64',
      )}
    >
      {/* Cabecera de marca */}
      <div
        className={cn(
          'flex items-center border-b border-line px-4 py-4',
          sidebarCollapsed ? 'justify-center' : 'justify-between',
        )}
      >
        <NavLink
          to="/"
          className="flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <DumeMark />
          {!sidebarCollapsed ? (
            <div className="flex flex-col">
              <span className="font-display text-lg font-bold tracking-tight text-ink leading-none">
                Dume
              </span>
              <span className="mt-0.5 text-[11px] font-medium text-ink-muted">
                Anime · Donghua · Manga
              </span>
            </div>
          ) : null}
        </NavLink>

        {!sidebarCollapsed ? (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label="Colapsar barra lateral"
            title="Colapsar barra lateral"
            className="inline-flex size-9 items-center justify-center rounded-xl text-ink-secondary hover:bg-muted-surface hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <PanelLeftClose className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Enlaces de navegación */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              title={sidebarCollapsed ? item.label : undefined}
              aria-label={sidebarCollapsed ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  sidebarCollapsed && 'justify-center px-0',
                  isActive ? 'text-ink' : 'text-ink-secondary hover:text-ink hover:bg-muted-surface/70',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      transition={pillSpring}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-elevated border border-line-strong shadow-xs"
                    />
                  ) : null}
                  <Icon
                    className={cn(
                      'relative z-10 size-4.5 shrink-0 transition-colors',
                      isActive ? 'text-accent' : 'text-ink-secondary',
                    )}
                    aria-hidden="true"
                  />
                  {!sidebarCollapsed ? (
                    <span className="relative z-10 truncate">{item.label}</span>
                  ) : null}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Pie de barra lateral: tema y expandir */}
      <div className="border-t border-line p-3 space-y-1.5">
        <button
          type="button"
          onClick={cycleTheme}
          aria-label={`Cambiar tema (${THEME_LABELS[theme]})`}
          title={THEME_LABELS[theme]}
          className={cn(
            'flex w-full min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink-secondary hover:bg-muted-surface hover:text-ink cursor-pointer transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            sidebarCollapsed && 'justify-center px-0',
          )}
        >
          <ThemeIcon theme={theme} />
          {!sidebarCollapsed ? <span className="truncate">{THEME_LABELS[theme]}</span> : null}
        </button>

        {sidebarCollapsed ? (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label="Expandir barra lateral"
            title="Expandir barra lateral"
            className="flex w-full min-h-11 items-center justify-center rounded-xl text-ink-secondary hover:bg-muted-surface hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <PanelLeftOpen className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </aside>
  );
}
