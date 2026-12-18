import { type ReactNode, Suspense, lazy, useEffect, useState } from 'react';
import { m } from 'framer-motion';
import { Outlet, useLocation } from 'react-router';
import { cn } from '@/lib/cn';
import { pageTransition } from '@/lib/motion';
import { AppStatusBanner } from './AppStatusBanner';
import { MobileBottomNav, MobileHeader } from './MobileBottomNav';
import { TopNavbar } from './TopNavbar';

const CommandPaletteModal = lazy(() => import('./CommandPaletteModal'));

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  return target.isContentEditable || Boolean(target.closest('[contenteditable="true"]'));
}

/**
 * Standard inner container for pages without a full-bleed hero banner.
 * Automatically clears the fixed desktop TopNavbar (`lg:pt-24`).
 */
export function PageContainer({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn('mx-auto w-full max-w-[1400px] px-4 pt-5 sm:px-6 lg:px-8 lg:pt-24', className)}
    >
      {children}
    </div>
  );
}

export function AppShell() {
  const location = useLocation();
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') {
        return;
      }

      if (!isCommandPaletteOpen && isEditableElement(event.target)) {
        return;
      }

      event.preventDefault();
      setIsCommandPaletteOpen((prev) => !prev);
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [isCommandPaletteOpen]);

  return (
    <div className="relative flex min-h-dvh flex-col bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xl focus:border focus:border-accent focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink focus:shadow-elevated focus:outline-none focus:ring-2 focus:ring-accent"
      >
        Saltar al contenido principal
      </a>

      <TopNavbar onOpenCommandPalette={() => setIsCommandPaletteOpen(true)} />
      <MobileHeader />

      <main id="main-content" tabIndex={-1} className="flex-1 pb-24 focus:outline-none lg:pb-14">
        <m.div key={location.pathname} variants={pageTransition} initial="hidden" animate="visible">
          <Outlet />
        </m.div>
      </main>

      {isCommandPaletteOpen ? (
        <Suspense fallback={null}>
          <CommandPaletteModal
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
          />
        </Suspense>
      ) : null}

      <AppStatusBanner />
      <MobileBottomNav />
    </div>
  );
}
