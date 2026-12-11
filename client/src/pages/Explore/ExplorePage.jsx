import { CalendarDays, Flame, UsersRound, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/common/PageHeader';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { MemberCard } from '../../components/profile/MemberCard';
import { GroupCard } from '../../components/groups/GroupCard';
import { EventCard } from '../../components/events/EventCard';
import { PostCard } from '../../components/posts/PostCard';
import { SearchBox } from './SearchPage';
import { useAuth } from '../../context/AuthContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { community } from '../../services/communityService';

function Section({ title, icon: Icon, to, children }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between px-4 sm:px-0">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-ink"><Icon className="h-5 w-5 text-primary" aria-hidden="true" />{title}</h2>
        {to && <Link to={to} className="text-sm font-semibold text-primary hover:underline">See all</Link>}
      </div>
      {children}
    </section>
  );
}

const box = 'rounded-(--radius-card) border border-dashed border-border bg-white py-8';

/** Discover members, popular posts, groups and upcoming events. */
export default function ExplorePage() {
  useDocumentTitle('Explore');
  const { token } = useAuth();
  const { status, data, error, reload, setData } = useResource(() => community.explore(token), [token]);

  return (
    <div className="space-y-6">
      <PageHeader title="Explore" description="Find people, popular posts, groups and events in the community." />
      <div className="px-4 sm:px-0"><SearchBox autoFocus={false} /></div>
      {status === 'loading' && <ListSkeleton rows={4} className="px-4 sm:px-0" />}
      {status === 'error' && <ErrorState message={error} onRetry={reload} />}
      {status === 'ready' && (
        <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="space-y-8">
            <Section title="People you may know" icon={UserPlus} to="/app/friends">
              {data.members.length === 0 ? <EmptyState title="No suggestions yet" className={box}>Add interests to your profile to see members like you.</EmptyState> : (
                <ul className="grid gap-3 px-4 sm:grid-cols-2 sm:px-0">
                  {data.members.map((m) => <MemberCard key={m.id} compact member={m} onChange={(u) => setData((d) => ({ ...d, members: d.members.map((x) => (x.id === u.id ? u : x)) }))} />)}
                </ul>
              )}
            </Section>
            <Section title="Popular posts" icon={Flame}>
              {data.trendingPosts.length === 0 ? <EmptyState title="No popular posts this week" className={box}>Posts with the most reactions and comments show up here.</EmptyState> : (
                <div className="space-y-3 sm:space-y-4">
                  {data.trendingPosts.map((p) => (
                    <PostCard key={p.id} post={p} onChange={(u) => setData((d) => ({ ...d, trendingPosts: d.trendingPosts.map((x) => (x.id === u.id ? u : x)) }))} onDelete={(id) => setData((d) => ({ ...d, trendingPosts: d.trendingPosts.filter((x) => x.id !== id) }))} />
                  ))}
                </div>
              )}
            </Section>
          </div>
          <div className="space-y-8">
            <Section title="Groups" icon={UsersRound} to="/app/groups">
              {data.groups.length === 0 ? <EmptyState title="No groups yet" className={box} /> : <ul className="grid gap-3 px-4 sm:grid-cols-2 sm:px-0 xl:grid-cols-1">{data.groups.map((g) => <GroupCard key={g.id} group={g} />)}</ul>}
            </Section>
            <Section title="Upcoming events" icon={CalendarDays} to="/app/events">
              {data.events.length === 0 ? <EmptyState title="No upcoming events" className={box} /> : <ul className="grid gap-3 px-4 sm:px-0">{data.events.map((e) => <EventCard key={e.id} event={e} />)}</ul>}
            </Section>
          </div>
        </div>
      )}
    </div>
  );
}
