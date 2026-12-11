import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, SearchX } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { Tabs } from '../../components/common/Tabs';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { MemberCard } from '../../components/profile/MemberCard';
import { GroupCard } from '../../components/groups/GroupCard';
import { EventCard } from '../../components/events/EventCard';
import { PostCard } from '../../components/posts/PostCard';
import { inputClasses } from '../../components/forms/TextField';
import { useAuth } from '../../context/AuthContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { community } from '../../services/communityService';
import { cn } from '../../utils/cn';

/** Search field that opens the results page. */
export function SearchBox({ initial = '', autoFocus }) {
  const navigate = useNavigate();
  const [q, setQ] = useState(initial);
  useEffect(() => setQ(initial), [initial]);
  return (
    <form role="search" className="relative" onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 2) navigate(`/app/search?q=${encodeURIComponent(q.trim())}`); }}>
      <label htmlFor="community-search" className="sr-only">Search members, posts, groups and events</label>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input id="community-search" type="search" autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} minLength={2} maxLength={100} placeholder="Search members, posts, groups and events" className={cn(inputClasses(), 'h-12 pl-10')} />
    </form>
  );
}

const TYPES = [
  { id: 'all', label: 'All' },
  { id: 'members', label: 'Members' },
  { id: 'posts', label: 'Posts' },
  { id: 'groups', label: 'Groups' },
  { id: 'events', label: 'Events' },
];

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const type = TYPES.some((t) => t.id === params.get('type')) ? params.get('type') : 'all';
  useDocumentTitle(q ? `Search: ${q}` : 'Search');
  const { token } = useAuth();
  const { status, data, error, reload, setData } = useResource(() => (q.length >= 2 ? community.search(token, q, type) : Promise.resolve(null)), [q, type]);

  const replace = (key) => (item) => setData((d) => ({ ...d, [key]: d[key].map((x) => (x.id === item.id ? item : x)) }));
  const total = data ? data.members.length + data.posts.length + data.groups.length + data.events.length : 0;
  const heading = (text) => type === 'all' && <h2 className="px-4 pt-2 text-sm font-semibold uppercase tracking-wider text-secondary-ink sm:px-0">{text}</h2>;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Search" />
      <div className="px-4 sm:px-0"><SearchBox initial={q} autoFocus={!q} /></div>
      {q.length >= 2 && <Tabs className="px-4 sm:px-0" label="Result type" value={type} onChange={(t) => setParams(t === 'all' ? { q } : { q, type: t })} tabs={TYPES} />}
      {q.length < 2 && <EmptyState icon={Search} title="Search the community" className="rounded-(--radius-card) border border-dashed border-border bg-white">Type at least 2 characters: a name, @username, a word from a post, a group or an event.</EmptyState>}
      {q.length >= 2 && status === 'loading' && <ListSkeleton className="px-4 sm:px-0" />}
      {status === 'error' && <ErrorState title="Search failed" message={error} onRetry={reload} />}
      {status === 'ready' && data && total === 0 && (
        <EmptyState icon={SearchX} title={`No results for “${q}”`} className="rounded-(--radius-card) border border-dashed border-border bg-white">Check the spelling or try fewer words.</EmptyState>
      )}
      {status === 'ready' && data && total > 0 && (
        <div className="space-y-4">
          {data.members.length > 0 && <>{heading('Members')}<ul className="space-y-3 px-4 sm:px-0">{data.members.map((m) => <MemberCard key={m.id} member={m} onChange={replace('members')} />)}</ul></>}
          {data.groups.length > 0 && <>{heading('Groups')}<ul className="grid gap-3 px-4 sm:grid-cols-2 sm:px-0">{data.groups.map((g) => <GroupCard key={g.id} group={g} />)}</ul></>}
          {data.events.length > 0 && <>{heading('Upcoming events')}<ul className="grid gap-3 px-4 sm:px-0">{data.events.map((e) => <EventCard key={e.id} event={e} />)}</ul></>}
          {data.posts.length > 0 && <>{heading('Posts')}<div className="space-y-3 sm:space-y-4">{data.posts.map((p) => <PostCard key={p.id} post={p} onChange={replace('posts')} onDelete={(id) => setData((d) => ({ ...d, posts: d.posts.filter((x) => x.id !== id) }))} />)}</div></>}
        </div>
      )}
    </div>
  );
}
