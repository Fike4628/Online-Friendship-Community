import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Megaphone, UsersRound } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Avatar } from '../../components/common/Avatar';
import { Skeleton } from '../../components/common/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { memberService } from '../../services/postService';
import { community } from '../../services/communityService';
import { timeAgo } from '../../utils/time';

const activities = ['Social media support', 'Challenge support', 'Online work', 'Skill sharing', 'Opportunities', 'Business promo'];

function Section({ title, icon: Icon, to, children }) {
  return (
    <Card className="p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
        {Icon && <Icon className="h-4 w-4 text-primary" aria-hidden="true" />} {title}
        {to && <Link to={to} className="ml-auto text-xs font-semibold text-primary hover:underline">See all</Link>}
      </h2>
      <div className="mt-3">{children}</div>
    </Card>
  );
}

/** Loads one sidebar list; `null` while loading, `false` if it failed. */
function useList(load, token) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    let live = true;
    load(token).then((r) => live && setItems(r)).catch(() => live && setItems(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  return items;
}

function Loading() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3"><Skeleton className="h-9 w-9 rounded-full" /><Skeleton className="h-3 w-28" /></div>
      ))}
    </div>
  );
}

/** Right column of the feed (desktop only). Everything here is live data from the server. */
export function FeedSidebar() {
  const { token } = useAuth();
  const members = useList((t) => memberService.suggested(t).then((r) => r.members), token);
  const events = useList((t) => community.events(t, { scope: 'upcoming', pageSize: 3 }).then((r) => r.events), token);
  const groups = useList((t) => community.groups(t, { pageSize: 3 }).then((r) => r.groups), token);
  const news = useList((t) => community.announcements(t).then((r) => r.announcements), token);
  const failed = members === false;

  return (
    <aside className="sticky top-20 hidden space-y-4 self-start lg:block" aria-label="Community">
      <Section title="What we do together">
        <ol className="grid grid-cols-2 gap-2">
          {activities.map((a, i) => (
            <li key={a} className="rounded-xl border border-border p-2.5 text-center">
              <span className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft font-display text-sm font-bold text-primary">{i + 1}</span>
              <span className="mt-1.5 block text-xs font-medium leading-tight text-ink">{a}</span>
            </li>
          ))}
        </ol>
      </Section>
      <Section title="New members">
        {failed && <p className="text-sm text-muted">Couldn't load members right now.</p>}
        {members === null && <Loading />}
        {members?.length === 0 && <p className="text-sm text-muted">You're one of our first members. Invite a friend!</p>}
        {members?.length > 0 && (
          <ul className="space-y-3">
            {members.map((m) => (
              <li key={m.id}>
                <Link to={`/app/members/${m.username}`} className="flex items-center gap-3 rounded-lg hover:bg-slate-50">
                  <Avatar name={m.fullName} src={m.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{m.fullName}</p>
                    <p className="truncate text-xs text-muted">{m.interests.length ? m.interests.join(' · ') : `@${m.username}`}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link to="/app/friends?tab=suggestions" className="mt-3 inline-block text-xs font-semibold text-primary hover:underline">Find more friends</Link>
      </Section>

      <Section title="Upcoming events" icon={CalendarDays} to="/app/events">
        {events === null && <Loading />}
        {events === false && <p className="text-sm text-muted">Couldn't load events right now.</p>}
        {events?.length === 0 && <p className="text-sm text-muted">No upcoming events. <Link to="/app/events" className="font-semibold text-primary hover:underline">Create one</Link></p>}
        {events?.length > 0 && (
          <ul className="space-y-3">
            {events.map((e) => (
              <li key={e.id}>
                <Link to={`/app/events/${e.id}`} className="block rounded-lg hover:bg-slate-50">
                  <p className="truncate text-sm font-medium text-ink">{e.title}</p>
                  <p className="text-xs text-muted">{new Date(e.startsAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · {e.attendeeCount} going</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Popular groups" icon={UsersRound} to="/app/groups">
        {groups === null && <Loading />}
        {groups === false && <p className="text-sm text-muted">Couldn't load groups right now.</p>}
        {groups?.length === 0 && <p className="text-sm text-muted">No groups yet. <Link to="/app/groups" className="font-semibold text-primary hover:underline">Start one</Link></p>}
        {groups?.length > 0 && (
          <ul className="space-y-3">
            {groups.map((g) => (
              <li key={g.id}>
                <Link to={`/app/groups/${g.id}`} className="flex items-center gap-3 rounded-lg hover:bg-slate-50">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary font-display text-sm font-bold text-secondary" aria-hidden="true">{g.name.slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0"><span className="block truncate text-sm font-medium text-ink">{g.name}</span><span className="text-xs text-muted">{g.memberCount} {g.memberCount === 1 ? 'member' : 'members'}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Announcements" icon={Megaphone}>
        {news === null && <Loading />}
        {news === false && <p className="text-sm text-muted">Couldn't load announcements right now.</p>}
        {news?.length === 0 && <p className="text-sm text-muted">No announcements right now.</p>}
        {news?.length > 0 && (
          <ul className="space-y-3">
            {news.map((a) => (
              <li key={a.id}>
                <p className="text-sm font-semibold text-ink">{a.title}</p>
                <p className="whitespace-pre-wrap text-sm text-muted">{a.body}</p>
                <p className="mt-0.5 text-xs text-muted">{timeAgo(a.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </aside>
  );
}
