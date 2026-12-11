import { CalendarDays, Lock, MapPin, Users } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { SectionHeading } from '../../components/common/SectionHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const groups = [
  { name: 'Book Lovers Club', members: 1240, category: 'Hobbies', color: 'from-secondary to-secondary-soft' },
  { name: 'Tech & Startups', members: 2310, category: 'Career', color: 'from-primary to-primary-light' },
  { name: 'Weekend Hikers', members: 860, category: 'Outdoors', color: 'from-mint to-primary-soft' },
  { name: 'Photography Walks', members: 640, category: 'Creative', color: 'from-primary-light to-mint' },
  { name: 'Language Exchange', members: 1520, category: 'Learning', color: 'from-secondary-dark to-secondary' },
  { name: 'Volunteers Network', members: 930, category: 'Social impact', color: 'from-primary-soft to-secondary-soft' },
];
const events = [
  { title: 'Community Hike', date: 'Sat, 14 Dec · 8:00 AM', place: 'Entoto Park', going: 46 },
  { title: 'Book Swap & Coffee', date: 'Sun, 22 Dec · 3:00 PM', place: 'Online', going: 82 },
  { title: 'New Year Get-Together', date: 'Sat, 10 Jan · 6:00 PM', place: 'Addis Ababa', going: 120 },
];

/** Public preview of the community. Member-only content stays locked until sign-in. */
export default function CommunityPage() {
  useDocumentTitle('Community');
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
      <SectionHeading eyebrow="Explore" title="A glimpse inside the community" description="Groups and events are where friendships happen. Become a member to join any of them." />

      <h2 className="mt-16 text-xl font-bold text-ink">Popular groups</h2>
      <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((g) => (
          <Card key={g.name} className="overflow-hidden">
            <div className={`h-24 bg-gradient-to-br ${g.color}`} />
            <div className="p-5">
              <Badge tone="neutral">{g.category}</Badge>
              <h3 className="mt-3 font-semibold text-ink">{g.name}</h3>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><Users className="h-4 w-4" aria-hidden="true" />{g.members.toLocaleString()} members</p>
            </div>
          </Card>
        ))}
      </div>

      <h2 className="mt-16 text-xl font-bold text-ink">Upcoming events</h2>
      <div className="mt-6 grid gap-6 md:grid-cols-3">
        {events.map((e) => (
          <Card key={e.title} className="p-5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-secondary-ink"><CalendarDays className="h-4 w-4" aria-hidden="true" />{e.date}</p>
            <h3 className="mt-2 font-semibold text-ink">{e.title}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><MapPin className="h-4 w-4" aria-hidden="true" />{e.place} · {e.going} going</p>
          </Card>
        ))}
      </div>

      <div className="mt-16 flex flex-col items-center gap-4 rounded-3xl border border-dashed border-primary/30 bg-primary-soft/50 px-6 py-12 text-center">
        <Lock className="h-8 w-8 text-primary" aria-hidden="true" />
        <h2 className="text-xl font-bold text-ink">Posts and member profiles are for members only</h2>
        <p className="max-w-lg text-muted">This keeps our community safe and personal. Join once for 100 ETB to see everything and start connecting.</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button to="/register">Join Our Community</Button>
          <Button to="/login" variant="outline">I'm already a member</Button>
        </div>
      </div>
    </div>
  );
}
