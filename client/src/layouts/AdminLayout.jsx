import { NavLink, Outlet, ScrollRestoration } from 'react-router-dom';
import { BarChart3, BookOpen, CalendarDays, CreditCard, FileText, Flag, History, LifeBuoy, LogOut, Megaphone, Users, UsersRound, ArrowLeft } from 'lucide-react';
import { Logo } from '../components/common/Logo';
import { Badge } from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { is } from '../routes/guards';
import { cn } from '../utils/cn';

// `admin: true` entries are for administrators only (the server enforces this as well).
export const adminNav = [
  { to: '/admin', label: 'Overview', Icon: BarChart3, end: true },
  { to: '/admin/users', label: 'Members', Icon: Users },
  { to: '/admin/reports', label: 'Reports', Icon: Flag },
  { to: '/admin/posts', label: 'Posts', Icon: FileText },
  { to: '/admin/groups', label: 'Groups', Icon: UsersRound },
  { to: '/admin/events', label: 'Events', Icon: CalendarDays },
  { to: '/admin/tickets', label: 'Support', Icon: LifeBuoy },
  { to: '/admin/payments', label: 'Payments', Icon: CreditCard, admin: true },
  { to: '/admin/rules', label: 'Rules', Icon: BookOpen, admin: true },
  { to: '/admin/announcements', label: 'Announcements', Icon: Megaphone, admin: true },
  { to: '/admin/audit', label: 'Audit log', Icon: History, admin: true },
];

/** Administration shell: sidebar on desktop, scrolling tab bar on small screens. */
export function AdminLayout() {
  const { user, signOut } = useAuth();
  const items = adminNav.filter((n) => !n.admin || user.role === 'admin');
  const link = ({ isActive }) =>
    cn('flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors', isActive ? 'bg-primary text-white' : 'text-muted hover:bg-white hover:text-ink');

  return (
    <div className="min-h-dvh bg-background">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:h-16 sm:px-6">
          <Logo to="/admin" className="shrink-0 [&>span]:hidden sm:[&>span]:inline" />
          <Badge tone={user.role === 'admin' ? 'accent' : 'secondary'}>{user.role === 'admin' ? 'Administrator' : 'Moderator'}</Badge>
          <div className="ml-auto flex items-center gap-1">
            {is.member(user) && (
              <NavLink to="/app" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted hover:bg-slate-100 hover:text-ink">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Community</span>
              </NavLink>
            )}
            <button onClick={signOut} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-danger hover:bg-danger-soft">
              <LogOut className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
        <nav aria-label="Administration" className="border-t border-border lg:hidden">
          <ul className="flex gap-1 overflow-x-auto px-3 py-2">
            {items.map(({ to, label, Icon, end }) => (
              <li key={to}><NavLink to={to} end={end} className={link}><Icon className="h-4 w-4" aria-hidden="true" />{label}</NavLink></li>
            ))}
          </ul>
        </nav>
      </header>
      <div className="mx-auto grid max-w-7xl gap-6 px-4 pb-16 pt-5 sm:px-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:pt-8">
        <nav aria-label="Administration" className="sticky top-24 hidden self-start lg:block">
          <ul className="space-y-0.5">
            {items.map(({ to, label, Icon, end }) => (
              <li key={to}><NavLink to={to} end={end} className={link}><Icon className="h-5 w-5" aria-hidden="true" />{label}</NavLink></li>
            ))}
          </ul>
        </nav>
        <main id="main" className="min-w-0">
          <Outlet />
        </main>
      </div>
      <ScrollRestoration />
    </div>
  );
}
