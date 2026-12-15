import { motion } from 'framer-motion';
import { BookmarkCheck, Monitor, Moon, Search, Settings, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink } from 'react-router';
import { cn } from '@/lib/cn';
import { pillSpring } from '@/lib/motion';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { ThemePreference } from '@/types/library';
import { DumeMark } from './DumeMark';
import { NAV_ITEMS } from './navItems';

const DESKTOP_NAV_LINKS = NAV_ITEMS.filter((item) => item.to !== '/ajustes');

const THEME_LABELS: Record<ThemePreference, string> = {
  dark: 'Tema oscuro',
  light: 'Tema claro',
  system: 'Tema del sistema',
};

function ThemeIcon({ theme }: { theme: ThemePreference }) {
  if (theme === 'dark') return <Moon className="size-4.5 shrink-0" aria-hidden="true" />;
  if (theme === 'light') return <Sun className="size-4.5 shrink-0" aria-hidden="true" />;
  return <Monitor className="size-4.5 shrink-0" aria-hidden="true" />;
}

/**
 * Translucent desktop top navigation bar inspired by streaming catalogs.
 * Bleeds smoothly over full-width hero banners and frosts upon scrolling.
 */
export function TopNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const theme = usePreferencesStore((state) => state.theme);
  const cycleTheme = usePreferencesStore((state) => state.cycleTheme);

  useEffect(() => {
    const onScroll = (): void => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <header
      className={cn(
        'hidden lg:block fixed inset-x-0 top-0 z-40 h-16 transition-[background-color,border-color,backdrop-filter] duration-200',
        scrolled
          ? 'border-b border-line bg-overlay backdrop-blur-xl shadow-xs'
          : 'border-b border-transparent bg-gradient-to-b from-canvas/88 via-canvas/45 to-transparent',
      )}
    >
      <div className="mx-auto flex h-full w-full max-w-[1400px] items-center justify-between gap-6 px-6 xl:px-8">
        <div className="flex items-center gap-6">
          <NavLink
            to="/"
            className="flex items-center gap-2.5 rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <DumeMark />
            <span className="font-display text-lg font-extrabold tracking-tight text-ink">
              Dume
            </span>
          </NavLink>

          <nav aria-label="Navegación principal" className="flex items-center gap-1">
            {DESKTOP_NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'relative inline-flex h-10 items-center rounded-xl px-3.5 text-sm font-medium transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    isActive
                      ? 'text-ink'
                      : 'text-ink-secondary hover:text-ink hover:bg-muted-surface/55',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive ? (
                      <motion.span
                        layoutId="topnav-active-pill"
                        transition={pillSpring}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-xl border border-line-strong bg-elevated/90 shadow-xs"
                      />
                    ) : null}
                    <span className="relative z-10">{item.label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-1.5">
          <NavLink
            to="/descubrir"
            aria-label="Buscar en catálogo"
            title="Buscar en catálogo"
            className={({ isActive }) =>
              cn(
                'inline-flex size-10 items-center justify-center rounded-xl transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                isActive
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-secondary hover:bg-muted-surface/70 hover:text-ink',
              )
            }
          >
            <Search className="size-4.5" aria-hidden="true" />
          </NavLink>

          <NavLink
            to="/biblioteca"
            aria-label="Mi Biblioteca"
            title="Mi Biblioteca"
            className={({ isActive }) =>
              cn(
                'inline-flex size-10 items-center justify-center rounded-xl transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                isActive
                  ? 'bg-jade-soft text-jade'
                  : 'text-ink-secondary hover:bg-muted-surface/70 hover:text-ink',
              )
            }
          >
            <BookmarkCheck className="size-4.5" aria-hidden="true" />
          </NavLink>

          <button
            type="button"
            onClick={cycleTheme}
            aria-label={`Cambiar tema (${THEME_LABELS[theme]})`}
            title={THEME_LABELS[theme]}
            className="inline-flex size-10 items-center justify-center rounded-xl text-ink-secondary hover:bg-muted-surface/70 hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ThemeIcon theme={theme} />
          </button>

          <NavLink
            to="/ajustes"
            aria-label="Ajustes"
            title="Ajustes"
            className={({ isActive }) =>
              cn(
                'inline-flex size-10 items-center justify-center rounded-xl transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                isActive
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-secondary hover:bg-muted-surface/70 hover:text-ink',
              )
            }
          >
            <Settings className="size-4.5" aria-hidden="true" />
          </NavLink>
        </div>
      </div>
    </header>
  );
}
