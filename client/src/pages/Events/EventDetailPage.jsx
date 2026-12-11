import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Clock, ExternalLink, Flag, MapPin, Pencil, Trash2, Users, Video, XCircle } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Avatar } from '../../components/common/Avatar';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Alert } from '../../components/common/Alert';
import { Skeleton } from '../../components/common/Skeleton';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ReportDialog } from '../../components/common/ReportDialog';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { EventFormModal } from '../../components/events/EventFormModal';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { community } from '../../services/communityService';

const fmt = (v, opts) => new Date(v).toLocaleString('en-US', opts);

function Attendees({ eventId, version }) {
  const { token } = useAuth();
  const { status, data, error, reload } = useResource(() => community.attendees(token, eventId), [eventId, version]);
  if (status === 'loading') return <ListSkeleton rows={2} />;
  if (status === 'error') return <ErrorState message={error} onRetry={reload} />;
  if (!data.attendees.length) return <p className="text-sm text-muted">Nobody has joined yet. Be the first!</p>;
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {data.attendees.map((a) => (
        <li key={a.id}>
          <Link to={`/app/members/${a.username}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-slate-50">
            <Avatar name={a.fullName} src={a.avatarUrl} size="sm" />
            <span className="min-w-0"><span className="block truncate text-sm font-semibold text-ink">{a.fullName}</span><span className="block truncate text-xs text-muted">@{a.username}</span></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function EventDetailPage() {
  const { eventId } = useParams();
  const { token } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { status, data, error, reload, setData } = useResource(() => community.event(token, eventId), [eventId]);
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState('');
  const [editing, setEditing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [version, setVersion] = useState(0);
  const event = data?.event;
  useDocumentTitle(event?.title ?? 'Event');

  if (status === 'loading') return <Card className="mx-auto max-w-3xl p-6" role="status" aria-label="Loading event"><Skeleton className="h-8 w-72 max-w-full" /><Skeleton className="mt-3 h-4 w-48" /></Card>;
  if (status === 'error') return <div className="mx-auto max-w-3xl"><ErrorState title="We couldn't open this event" message={error} onRetry={reload} /></div>;

  async function act(key, fn, done) {
    setBusy(key);
    try {
      const res = await fn();
      if (res?.event) setData({ event: res.event });
      else await reload({ quiet: true });
      setVersion((v) => v + 1);
      if (done) toast.success(done);
    } catch (err) {
      toast.error(err.message);
      reload({ quiet: true });
    } finally {
      setBusy('');
      setConfirm('');
    }
  }

  async function remove() {
    setBusy('delete');
    try {
      await community.deleteEvent(token, event.id);
      toast.success('Event deleted.');
      navigate('/app/events', { replace: true });
    } catch (err) {
      toast.error(err.message);
      setBusy('');
    }
  }

  const upcoming = event.status === 'upcoming';
  const full = event.spotsLeft === 0 && !event.going;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/app/events" className="ml-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-primary sm:ml-0"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> All events</Link>
      <Card className="overflow-hidden rounded-none border-x-0 sm:rounded-(--radius-card) sm:border-x">
        <div className="bg-primary px-4 py-6 text-white sm:px-6">
          <p className="text-sm font-semibold text-secondary">{fmt(event.startsAt, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
          <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">{event.title}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            {event.status === 'cancelled' && <Badge tone="danger">Cancelled</Badge>}
            {event.status === 'ended' && <Badge tone="neutral">Ended</Badge>}
            {event.going && upcoming && <Badge tone="accent">You're going</Badge>}
            {event.isOrganizer && <Badge tone="secondary">You're the organiser</Badge>}
          </div>
        </div>
        <div className="space-y-4 px-4 py-5 sm:px-6">
          <ul className="space-y-2 text-sm text-ink">
            <li className="flex gap-2.5"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{fmt(event.startsAt, { hour: 'numeric', minute: '2-digit' })}{event.endsAt && ` – ${fmt(event.endsAt, { dateStyle: new Date(event.endsAt).toDateString() === new Date(event.startsAt).toDateString() ? undefined : 'medium', hour: 'numeric', minute: '2-digit' })}`}</li>
            {event.location && <li className="flex gap-2.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{event.location}</li>}
            {event.isOnline && (
              <li className="flex gap-2.5"><Video className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                {event.onlineUrl ? (
                  <a href={event.onlineUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all font-medium text-primary hover:underline">Join online <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></a>
                ) : <span className="text-muted">Online — the link appears when you join.</span>}
              </li>
            )}
            <li className="flex gap-2.5"><Users className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{event.attendeeCount} going{event.capacity && ` · ${event.spotsLeft} of ${event.capacity} places left`}</li>
            <li className="flex gap-2.5"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />Organised by <Link to={`/app/members/${event.organizer.username}`} className="font-medium text-primary hover:underline">{event.organizer.fullName}</Link></li>
          </ul>
          {event.description && <p className="whitespace-pre-wrap text-sm text-ink">{event.description}</p>}
          {event.status === 'cancelled' && <Alert tone="warning">This event was cancelled by the organiser.</Alert>}

          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            {upcoming && !event.isOrganizer && !event.going && (
              <Button variant="accent" disabled={full} loading={busy === 'join'} onClick={() => act('join', () => community.joinEvent(token, event.id), "You're going! The organiser has been told.")}>
                {full ? 'Event is full' : 'Join event'}
              </Button>
            )}
            {upcoming && event.going && !event.isOrganizer && (
              <Button variant="outline" loading={busy === 'leave'} onClick={() => act('leave', () => community.leaveEvent(token, event.id), "You're no longer going.")}>Can't go anymore</Button>
            )}
            {event.isOrganizer && upcoming && (
              <>
                <Button variant="outline" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" aria-hidden="true" /> Edit</Button>
                <Button variant="outline" onClick={() => setConfirm('cancel')}><XCircle className="h-4 w-4" aria-hidden="true" /> Cancel event</Button>
              </>
            )}
            {event.isOrganizer && <Button variant="ghost" className="text-danger hover:bg-danger-soft hover:text-danger" onClick={() => setConfirm('delete')}><Trash2 className="h-4 w-4" aria-hidden="true" /> Delete</Button>}
            {!event.isOrganizer && <Button variant="ghost" className="ml-auto" onClick={() => setReporting(true)}><Flag className="h-4 w-4" aria-hidden="true" /> Report</Button>}
          </div>
        </div>
      </Card>

      <Card className="p-4 sm:p-5">
        <h2 className="mb-3 font-semibold text-ink">Who's going</h2>
        <Attendees eventId={event.id} version={version} />
      </Card>

      {editing && <EventFormModal open event={event} onClose={() => setEditing(false)} onSaved={(e) => { setData({ event: e }); toast.success('Event updated.'); }} />}
      <ReportDialog open={reporting} onClose={() => setReporting(false)} targetType="event" targetId={event.id} what="this event" />
      <ConfirmDialog open={confirm === 'cancel'} title="Cancel this event?" message="Everyone who joined will be notified. This can't be undone." confirmLabel="Cancel event" loading={busy === 'cancel'} onCancel={() => setConfirm('')} onConfirm={() => act('cancel', () => community.cancelEvent(token, event.id), 'Event cancelled. Attendees were notified.')} />
      <ConfirmDialog open={confirm === 'delete'} title="Delete this event?" message="It will disappear for everyone. Attendees are not notified — cancel it first if people are going." loading={busy === 'delete'} onCancel={() => setConfirm('')} onConfirm={remove} />
    </div>
  );
}
