import { NavLink } from 'react-router-dom';
import { bottomNav } from './memberNav';
import { cn } from '../../utils/cn';
import { CountBadge } from '../common/CountBadge';
import { useCounters } from '../../context/CountersContext';

export function MobileBottomNav() {
  const { counters } = useCounters();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {bottomNav.map(({ to, label, Icon, end, counter }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) => cn('flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium', isActive ? 'text-primary' : 'text-muted')}
            >
              <span className="relative">
                <Icon className="h-6 w-6" aria-hidden="true" />
                {counter && <CountBadge count={counters[counter]} label="new" className="absolute -right-2.5 -top-1.5" />}
              </span>
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
