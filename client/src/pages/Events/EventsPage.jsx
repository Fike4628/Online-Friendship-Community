import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, Plus, Search } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { Tabs } from '../../components/common/Tabs';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { EventCard } from '../../components/events/EventCard';
import { EventFormModal } from '../../components/events/EventFormModal';
import { inputClasses } from '../../components/forms/TextField';
import { useAuth } from '../../context/AuthContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { community } from '../../services/communityService';
import { cn } from '../../utils/cn';

const SCOPES = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'going', label: "I'm going" },
  { id: 'mine', label: 'Organised by me' },
  { id: 'past', label: 'Past' },
];
const EMPTY = {
  upcoming: ['No upcoming events', 'Create the first one and invite the community.'],
  going: ["You haven't joined any events", 'Browse upcoming events and join the ones you like.'],
  mine: ["You haven't organised an event", 'Online meetups, study sessions, challenges — anything members can join.'],
  past: ['No past events', 'Events that have ended will appear here.'],
};

export default function EventsPage() {
  useDocumentTitle('Events');
  const { token } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const scope = SCOPES.some((s) => s.id === params.get('scope')) ? params.get('scope') : 'upcoming';
  const q = params.get('q') ?? '';
  const [text, setText] = useState(q);
  const [page, setPage] = useState(1);
  const [events, setEvents] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => setPage(1), [scope, q]);
  const { status, error, reload } = useResource(async () => {
    const res = await community.events(token, { scope, q, page, pageSize: 12 });
    setEvents((list) => (page === 1 ? res.events : [...list, ...res.events]));
    setHasMore(res.hasMore);
  }, [scope, q, page]);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };
  const [title, hint] = EMPTY[scope];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title="Events"
        description="Meet members online or in person."
        actions={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" aria-hidden="true" /> Create event</Button>}
      />
      <Tabs className="px-4 sm:px-0" label="Events" value={scope} onChange={(s) => update({ scope: s === 'upcoming' ? '' : s })} tabs={SCOPES} />
      <form role="search" className="relative mx-4 sm:mx-0" onSubmit={(e) => { e.preventDefault(); update({ q: text.trim() }); }}>
        <label htmlFor="event-search" className="sr-only">Search events</label>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input id="event-search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search events" className={cn(inputClasses(), 'h-11 pl-10')} />
      </form>
      {status === 'error' && <ErrorState message={error} onRetry={reload} />}
      {status === 'loading' && page === 1 && <ListSkeleton className="px-4 sm:px-0" />}
      {status !== 'error' && !(status === 'loading' && page === 1) && events.length === 0 && (
        <EmptyState icon={CalendarDays} title={q ? 'No events match' : title} className="rounded-(--radius-card) border border-dashed border-border bg-white"
          action={scope !== 'past' && <Button size="sm" onClick={() => setCreating(true)}><Plus className="h-4 w-4" aria-hidden="true" /> Create event</Button>}>
          {q ? 'Try a different search.' : hint}
        </EmptyState>
      )}
      {events.length > 0 && <ul className="grid gap-3 px-4 sm:px-0">{events.map((e) => <EventCard key={e.id} event={e} />)}</ul>}
      {hasMore && <div className="text-center"><Button variant="ghost" size="sm" loading={status === 'loading'} onClick={() => setPage((p) => p + 1)}>Show more events</Button></div>}
      {creating && <EventFormModal open onClose={() => setCreating(false)} onSaved={(e) => navigate(`/app/events/${e.id}`)} />}
    </div>
  );
}
