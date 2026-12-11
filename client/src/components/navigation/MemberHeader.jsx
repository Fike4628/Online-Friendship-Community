import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, MessageCircle, Search } from 'lucide-react';
import { Logo } from '../common/Logo';
import { UserMenu } from './UserMenu';
import { CountBadge } from '../common/CountBadge';
import { useCounters } from '../../context/CountersContext';

const iconLink = 'relative rounded-full p-2.5 text-muted hover:bg-slate-100 hover:text-ink';

export function MemberHeader() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const { counters } = useCounters();

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-3 sm:h-16 sm:px-6">
        <Logo to="/app" className="shrink-0 [&>span]:hidden sm:[&>span]:inline" />
        <form
          role="search"
          className="mx-auto hidden w-full max-w-md md:block"
          onSubmit={(e) => {
            e.preventDefault();
            navigate(q.trim() ? `/app/search?q=${encodeURIComponent(q.trim())}` : '/app/search');
          }}
        >
          <label className="relative block">
            <span className="sr-only">Search members, posts, groups and events</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              type="search"
              placeholder="Search people, posts and groups"
              className="h-10 w-full rounded-full border border-transparent bg-slate-100 pl-10 pr-4 text-sm placeholder:text-slate-400 focus:border-primary focus:bg-white focus:outline-none focus:ring-4 focus:ring-primary/10"
            />
          </label>
        </form>
        <nav className="ml-auto flex items-center gap-1 md:ml-0" aria-label="Account">
          <Link to="/app/search" className={`${iconLink} md:hidden`} aria-label="Search">
            <Search className="h-5 w-5" />
          </Link>
          <Link to="/app/messages" className={`${iconLink} hidden md:block`} aria-label={`Messages${counters.messages ? `, ${counters.messages} unread` : ''}`}>
            <MessageCircle className="h-5 w-5" />
            <CountBadge count={counters.messages} className="absolute right-0.5 top-0.5" />
          </Link>
          <Link to="/app/notifications" className={iconLink} aria-label={`Notifications${counters.notifications ? `, ${counters.notifications} unread` : ''}`}>
            <Bell className="h-5 w-5" />
            <CountBadge count={counters.notifications} className="absolute right-0.5 top-0.5" />
          </Link>
          <div className="ml-1"><UserMenu /></div>
        </nav>
      </div>
    </header>
  );
}
