import { Outlet, ScrollRestoration } from 'react-router-dom';
import { MemberHeader } from '../components/navigation/MemberHeader';
import { MemberSidebar } from '../components/navigation/MemberSidebar';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { CountersProvider } from '../context/CountersContext';

/**
 * Member application shell (spec 4.1 / section 8):
 * mobile: one column + bottom bar · tablet: icon sidebar + content · desktop: sidebar + content + right column.
 * Pages render their own right column via <aside className="hidden lg:block">.
 */
export function MemberLayout() {
  return (
    <CountersProvider>
    <div className="min-h-dvh bg-background">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <MemberHeader />
      <div className="mx-auto grid max-w-7xl gap-6 px-0 pb-24 pt-4 sm:px-6 md:grid-cols-[4rem_1fr] md:pb-10 md:pt-6 lg:grid-cols-[15rem_1fr]">
        <MemberSidebar />
        <main id="main" className="min-w-0">
          <Outlet />
        </main>
      </div>
      <MobileBottomNav />
      <ScrollRestoration />
    </div>
    </CountersProvider>
  );
}
