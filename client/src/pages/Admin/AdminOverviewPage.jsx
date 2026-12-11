import { Link } from 'react-router-dom';
import { CalendarDays, CreditCard, FileText, Flag, LifeBuoy, MailCheck, Phone, UserCheck, UserPlus, Users, UserX, UsersRound } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { useAuth } from '../../context/AuthContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { admin } from '../../services/communityService';
import { formatMoney } from '../../utils/format';

function Stat({ label, value, Icon, to, tone = 'primary' }) {
  const body = (
    <Card className="flex h-full items-center gap-4 p-4 transition-colors hover:border-primary/40">
      <span className={tone === 'warn' ? 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning' : 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary'}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block font-display text-2xl font-bold text-ink">{value}</span>
        <span className="block truncate text-sm text-muted">{label}</span>
      </span>
    </Card>
  );
  return <li>{to ? <Link to={to} className="block h-full rounded-(--radius-card)">{body}</Link> : body}</li>;
}

function Growth({ growth }) {
  const max = Math.max(1, ...growth.map((g) => g.members));
  return (
    <Card className="p-5">
      <h2 className="font-semibold text-ink">New members per month</h2>
      <div className="mt-4 flex h-40 items-end gap-2" role="img" aria-label={growth.map((g) => `${g.month}: ${g.members}`).join(', ')}>
        {growth.map((g) => (
          <div key={g.month} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-xs font-semibold text-ink">{g.members}</span>
            <div className="w-full max-w-10 rounded-t-md bg-primary" style={{ height: `${Math.max(4, (g.members / max) * 100)}%` }} />
            <span className="text-[11px] text-muted">{new Date(`${g.month}-01T00:00:00`).toLocaleDateString('en-US', { month: 'short' })}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function AdminOverviewPage() {
  useDocumentTitle('Admin overview');
  const { token, user } = useAuth();
  const { status, data, error, reload } = useResource(() => admin.overview(token), [token]);

  return (
    <div className="space-y-6">
      <PageHeader className="px-0" title="Overview" description={`Welcome back, ${user.fullName.split(' ')[0]}. Here is what needs attention.`} />
      {status === 'loading' && <ListSkeleton rows={3} />}
      {status === 'error' && <ErrorState className="px-0" message={error} onRetry={reload} />}
      {data && (
        <>
          <section aria-label="Needs attention">
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Stat label="Open reports" value={data.moderation.openReports} Icon={Flag} to="/admin/reports?status=open" tone={data.moderation.openReports ? 'warn' : 'primary'} />
              <Stat label="Open support requests" value={data.moderation.openTickets} Icon={LifeBuoy} to="/admin/tickets?status=open" tone={data.moderation.openTickets ? 'warn' : 'primary'} />
              {data.payments && <Stat label="Payments pending" value={data.payments.pending} Icon={CreditCard} to="/admin/payments?status=pending" />}
              {data.payments && <Stat label="Membership revenue" value={formatMoney(data.payments.revenue)} Icon={CreditCard} to="/admin/payments?status=confirmed" />}
            </ul>
          </section>
          <section aria-labelledby="members-h" className="space-y-3">
            <h2 id="members-h" className="font-semibold text-ink">Members</h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <Stat label="Total accounts" value={data.members.total} Icon={Users} to="/admin/users" />
              <Stat label="Active members" value={data.members.active} Icon={UserCheck} to="/admin/users?status=active" />
              <Stat label="Joined in the last 30 days" value={data.members.new30d} Icon={UserPlus} to="/admin/users" />
              <Stat label="Suspended" value={data.members.suspended} Icon={UserX} to="/admin/users?status=suspended" />
              <Stat label="Email verified" value={data.members.emailVerified} Icon={MailCheck} to="/admin/users?verified=email" />
              <Stat label="Phone verified" value={data.members.phoneVerified} Icon={Phone} to="/admin/users?verified=phone" />
            </ul>
          </section>
          <section aria-labelledby="content-h" className="space-y-3">
            <h2 id="content-h" className="font-semibold text-ink">Content</h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Stat label="Posts" value={data.content.posts} Icon={FileText} to="/admin/posts" />
              <Stat label="Posts this week" value={data.content.posts7d} Icon={FileText} to="/admin/posts" />
              <Stat label="Groups" value={data.content.groups} Icon={UsersRound} to="/admin/groups" />
              <Stat label="Upcoming events" value={data.content.upcomingEvents} Icon={CalendarDays} to="/admin/events" />
            </ul>
          </section>
          <Growth growth={data.growth} />
        </>
      )}
    </div>
  );
}
