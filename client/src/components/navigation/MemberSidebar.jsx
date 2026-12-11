import { NavLink } from 'react-router-dom';
import { Avatar } from '../common/Avatar';
import { useAuth } from '../../context/AuthContext';
import { memberNav } from './memberNav';
import { cn } from '../../utils/cn';
import { CountBadge } from '../common/CountBadge';
import { useCounters } from '../../context/CountersContext';

/** Left navigation: icons only on tablet, icons and labels on desktop. Hidden on mobile. */
export function MemberSidebar() {
  const { user } = useAuth();
  const { counters } = useCounters();
  return (
    <nav aria-label="Main" className="sticky top-20 hidden self-start md:block">
      <NavLink to="/app/profile" className="mb-3 hidden items-center gap-3 rounded-xl p-2 hover:bg-white lg:flex">
        <Avatar name={user.fullName} src={user.avatarUrl} size="md" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-ink">{user.fullName}</span>
          <span className="block truncate text-xs text-muted">@{user.username}</span>
        </span>
      </NavLink>
      <ul className="space-y-0.5">
        {memberNav.map(({ to, label, Icon, end, counter }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              title={label}
              className={({ isActive }) =>
                cn(
                  'relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive ? 'bg-primary-soft text-primary' : 'text-muted hover:bg-white hover:text-ink',
                )
              }
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="sr-only lg:not-sr-only">{label}</span>
              {counter && <CountBadge count={counters[counter]} label="new" className="absolute right-1 top-1 lg:static lg:ml-auto" />}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
