import { Link } from 'react-router-dom';
import { MapPin, Users, Video } from 'lucide-react';
import { Badge } from '../common/Badge';

export const eventDate = (value) => new Date(value);

/** An event in a list (events page, explore, search). */
export function EventCard({ event }) {
  const d = eventDate(event.startsAt);
  return (
    <li>
      <Link to={`/app/events/${event.id}`} className="flex h-full gap-4 rounded-2xl border border-border bg-white p-4 transition-colors hover:border-primary/40">
        <span className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-primary text-white" aria-hidden="true">
          <span className="text-[11px] font-semibold uppercase text-secondary">{d.toLocaleDateString('en-US', { month: 'short' })}</span>
          <span className="font-display text-2xl font-bold leading-none">{d.getDate()}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate font-semibold text-ink">{event.title}</span>
            {event.status === 'cancelled' && <Badge tone="danger">Cancelled</Badge>}
            {event.status === 'ended' && <Badge tone="neutral">Ended</Badge>}
            {event.going && event.status === 'upcoming' && <Badge tone="success">Going</Badge>}
          </span>
          <span className="block text-sm text-muted">{d.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>
          <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
            {event.location && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{event.location}</span>}
            {event.isOnline && <span className="flex items-center gap-1"><Video className="h-3.5 w-3.5" aria-hidden="true" />Online</span>}
            <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden="true" />{event.attendeeCount} going{event.spotsLeft != null && ` · ${event.spotsLeft} places left`}</span>
          </span>
        </span>
      </Link>
    </li>
  );
}
