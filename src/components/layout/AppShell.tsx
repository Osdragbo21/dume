import type { ReactNode } from 'react';
import { m } from 'framer-motion';
import { Outlet, useLocation } from 'react-router';
import { cn } from '@/lib/cn';
import { pageTransition } from '@/lib/motion';
import { MobileBottomNav, MobileHeader } from './MobileBottomNav';
import { TopNavbar } from './TopNavbar';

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
      className={cn(
        'mx-auto w-full max-w-[1400px] px-4 pt-5 sm:px-6 lg:px-8 lg:pt-24',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function AppShell() {
  const location = useLocation();

  return (
    <div className="relative flex min-h-dvh flex-col bg-canvas text-ink">
      <TopNavbar />
      <MobileHeader />

      <main className="flex-1 pb-24 lg:pb-14">
        <m.div
          key={location.pathname}
          variants={pageTransition}
          initial="hidden"
          animate="visible"
        >
          <Outlet />
        </m.div>
      </main>

      <MobileBottomNav />
    </div>
  );
}
