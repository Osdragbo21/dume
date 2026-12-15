import { m } from 'framer-motion';
import { Outlet, useLocation } from 'react-router';
import { pageTransition } from '@/lib/motion';
import { MobileBottomNav, MobileHeader } from './MobileBottomNav';
import { Sidebar } from './Sidebar';

export function AppShell() {
  const location = useLocation();

  return (
    <div className="flex min-h-dvh bg-canvas text-ink">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:py-8">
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
    </div>
  );
}
