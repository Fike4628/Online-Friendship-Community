import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CalendarDays, Bookmark, HelpCircle, LayoutDashboard, LogOut, Settings, ShieldCheck, User, UsersRound } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { useAuth } from '../../context/AuthContext';

const items = [
  { to: '/app/profile', label: 'My profile', Icon: User },
  { to: '/app/groups', label: 'Groups', Icon: UsersRound, mobileOnly: true },
  { to: '/app/events', label: 'Events', Icon: CalendarDays, mobileOnly: true },
  { to: '/app/saved', label: 'Saved posts', Icon: Bookmark, mobileOnly: true },
  { to: '/app/notifications', label: 'Notifications', Icon: Bell, mobileOnly: true },
  { to: '/app/verification', label: 'Phone & email verification', Icon: ShieldCheck },
  { to: '/app/settings', label: 'Settings', Icon: Settings },
  { to: '/app/help', label: 'Help & support', Icon: HelpCircle },
];

/** Avatar dropdown. On mobile it is also the "More" menu for destinations not in the bottom bar. */
export function UserMenu() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const root = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !root.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center rounded-full ring-offset-2 hover:ring-2 hover:ring-primary/30"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
      >
        <Avatar name={user.fullName} src={user.avatarUrl} size="sm" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-40 w-60 overflow-hidden rounded-xl border border-border bg-white py-1.5 shadow-xl">
          <div className="border-b border-border px-4 pb-3 pt-2">
            <p className="truncate text-sm font-semibold text-ink">{user.fullName}</p>
            <p className="truncate text-xs text-muted">@{user.username}</p>
          </div>
          {(user.role === 'admin' || user.role === 'moderator') && (
            <Link to="/admin" role="menuitem" onClick={() => setOpen(false)} className="flex items-center gap-3 border-b border-border px-4 py-2.5 text-sm font-semibold text-primary hover:bg-slate-50">
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> {user.role === 'admin' ? 'Admin dashboard' : 'Moderation dashboard'}
            </Link>
          )}
          {items.map(({ to, label, Icon, mobileOnly }) => (
            <Link
              key={to}
              to={to}
              role="menuitem"
              onClick={() => setOpen(false)}
              className={`flex items-center gap-3 px-4 py-2.5 text-sm text-ink hover:bg-slate-50 ${mobileOnly ? 'lg:hidden' : ''}`}
            >
              <Icon className="h-4 w-4 text-muted" aria-hidden="true" /> {label}
            </Link>
          ))}
          <button role="menuitem" onClick={signOut} className="flex w-full items-center gap-3 border-t border-border px-4 py-2.5 text-sm text-danger hover:bg-danger-soft">
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
