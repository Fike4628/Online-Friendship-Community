import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, BadgeCheck, Bell, CalendarDays, CheckCheck, Flag, Heart, LifeBuoy, MessageCircle, ShieldAlert, UserCheck, UserPlus, UsersRound } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Avatar } from '../../components/common/Avatar';
import { Button } from '../../components/common/Button';
import { PageHeader } from '../../components/common/PageHeader';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { useAuth } from '../../context/AuthContext';
import { useCounters } from '../../context/CountersContext';
import { useToast } from '../../context/ToastContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { community } from '../../services/communityService';
import { timeAgo } from '../../utils/time';
import { cn } from '../../utils/cn';

const name = (n) => n.actor?.fullName ?? 'Someone';

/** Text, icon and destination for each notification type. */
export function describe(n) {
  const d = n.data ?? {};
  switch (n.type) {
    case 'friend_request': return { Icon: UserPlus, text: <><b>{name(n)}</b> sent you a friend request.</>, to: '/app/friends' };
    case 'friend_accepted': return { Icon: UserCheck, text: <><b>{name(n)}</b> accepted your friend request.</>, to: n.actor ? `/app/members/${n.actor.username}` : '/app/friends' };
    case 'post_reaction': return { Icon: Heart, text: <><b>{name(n)}</b> reacted to your post.</>, to: `/app/posts/${n.entityId}` };
    case 'post_comment': return { Icon: MessageCircle, text: <><b>{name(n)}</b> commented: “{d.excerpt}”</>, to: `/app/posts/${n.entityId}` };
    case 'group_join_request': return { Icon: UsersRound, text: <><b>{name(n)}</b> asked to join <b>{d.groupName}</b>.</>, to: `/app/groups/${n.entityId}?tab=requests` };
    case 'group_join_approved': return { Icon: UsersRound, text: <>You're now a member of <b>{d.groupName}</b>.</>, to: `/app/groups/${n.entityId}` };
    case 'event_attendee': return { Icon: CalendarDays, text: <><b>{name(n)}</b> is going to <b>{d.title}</b>.</>, to: `/app/events/${n.entityId}` };
    case 'event_cancelled': return { Icon: CalendarDays, text: <><b>{d.title}</b> was cancelled by the organiser.</>, to: `/app/events/${n.entityId}` };
    case 'report_resolved': return { Icon: Flag, text: <>Thanks for your report. Our moderators reviewed it{d.outcome === 'resolved' ? ' and took action' : ''}.</>, to: null };
    case 'support_reply': return { Icon: LifeBuoy, text: <>Support replied to <b>{d.subject}</b>.</>, to: '/app/help' };
    case 'membership_approved': return { Icon: BadgeCheck, text: <>Your payment of <b>{d.amount} {d.currency ?? 'ETB'}</b> was approved. Welcome to the community!</>, to: '/app/profile', tone: 'success' };
    case 'warning': return { Icon: AlertTriangle, text: <>Warning from the moderators: {d.message}</>, to: '/rules', tone: 'warning' };
    case 'content_removed': return { Icon: ShieldAlert, text: <>Your {d.kind} was removed by a moderator. Reason: {d.reason}</>, to: '/rules', tone: 'warning' };
    default: return { Icon: Bell, text: 'You have a new notification.', to: null };
  }
}

export default function NotificationsPage() {
  useDocumentTitle('Notifications');
  const { token } = useAuth();
  const { refresh } = useCounters();
  const toast = useToast();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const { status, error, reload } = useResource(async () => {
    const res = await community.notifications(token, page);
    setItems((list) => (page === 1 ? res.notifications : [...list, ...res.notifications.filter((n) => !list.some((x) => x.id === n.id))]));
    setHasMore(res.hasMore);
    return res;
  }, [page]);

  async function open(n) {
    if (!n.read) {
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      community.readNotification(token, n.id).then(refresh).catch(() => {});
    }
    const { to } = describe(n);
    if (to) navigate(to);
  }

  async function readAll() {
    setMarkingAll(true);
    try {
      await community.readAllNotifications(token);
      setItems((list) => list.map((n) => ({ ...n, read: true })));
      refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setMarkingAll(false);
    }
  }

  const unread = items.filter((n) => !n.read).length;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title="Notifications"
        description={unread ? `${unread} unread` : 'You are all caught up.'}
        actions={unread > 0 && <Button size="sm" variant="outline" loading={markingAll} onClick={readAll}><CheckCheck className="h-4 w-4" aria-hidden="true" /> Mark all as read</Button>}
      />
      {status === 'loading' && page === 1 && <ListSkeleton rows={4} className="px-4 sm:px-0" />}
      {status === 'error' && <ErrorState message={error} onRetry={reload} />}
      {status !== 'loading' && status !== 'error' && items.length === 0 && (
        <EmptyState icon={Bell} title="No notifications yet" className="rounded-(--radius-card) border border-dashed border-border bg-white">
          Friend requests, comments, reactions and group or event updates will appear here.
        </EmptyState>
      )}
      {items.length > 0 && (
        <Card className="overflow-hidden rounded-none border-x-0 sm:rounded-(--radius-card) sm:border-x">
          <ul>
            {items.map((n) => {
              const { Icon, text, to, tone } = describe(n);
              return (
                <li key={n.id} className="border-b border-border last:border-0">
                  <button
                    onClick={() => open(n)}
                    className={cn('flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-slate-50', !n.read && 'bg-primary-soft/60')}
                    aria-label={to ? undefined : 'Mark as read'}
                  >
                    <span className="relative shrink-0">
                      {n.actor ? <Avatar name={n.actor.fullName} src={n.actor.avatarUrl} size="md" /> : (
                        <span className={cn('flex h-11 w-11 items-center justify-center rounded-full', tone === 'warning' ? 'bg-warning-soft text-warning' : tone === 'success' ? 'bg-success-soft text-success' : 'bg-primary-soft text-primary')}><Icon className="h-5 w-5" aria-hidden="true" /></span>
                      )}
                      {n.actor && <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-secondary text-primary ring-2 ring-white"><Icon className="h-3 w-3" aria-hidden="true" /></span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-ink [&_b]:font-semibold">{text}</span>
                      <span className="mt-0.5 block text-xs text-muted">{timeAgo(n.createdAt)}</span>
                    </span>
                    {!n.read && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-secondary" aria-label="Unread" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {hasMore && (
        <div className="text-center"><Button variant="ghost" size="sm" loading={status === 'loading'} onClick={() => setPage((p) => p + 1)}>Show older notifications</Button></div>
      )}
    </div>
  );
}
