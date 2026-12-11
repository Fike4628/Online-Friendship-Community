import { useSearchParams } from 'react-router-dom';
import { Inbox, Search, Send, UserPlus, Users } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { Tabs } from '../../components/common/Tabs';
import { EmptyState } from '../../components/common/EmptyState';
import { Button } from '../../components/common/Button';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { MemberCard } from '../../components/profile/MemberCard';
import { useAuth } from '../../context/AuthContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { community } from '../../services/communityService';
import { timeAgo } from '../../utils/time';

const emptyBox = 'rounded-(--radius-card) border border-dashed border-border bg-white';

/** Friends, incoming and sent requests, and suggestions. */
export default function FriendsPage() {
  useDocumentTitle('Friends');
  const { token } = useAuth();
  const { status, data, error, reload } = useResource(() => community.friends(token), [token]);
  const [params, setParams] = useSearchParams();
  const tab = ['incoming', 'outgoing', 'suggestions'].includes(params.get('tab')) ? params.get('tab') : 'friends';
  const setTab = (t) => setParams(t === 'friends' ? {} : { tab: t }, { replace: true });

  // Any change can move a member between lists, so reload quietly from the server.
  const changed = () => reload({ quiet: true });

  const lists = data ?? { friends: [], incoming: [], outgoing: [], suggestions: [] };
  const tabs = [
    { id: 'friends', label: 'Friends', count: lists.friends.length },
    { id: 'incoming', label: 'Requests', count: lists.incoming.length },
    { id: 'outgoing', label: 'Sent', count: lists.outgoing.length },
    { id: 'suggestions', label: 'Suggestions' },
  ];

  const views = {
    friends: { items: lists.friends, empty: <EmptyState icon={Users} title="No friends yet" className={emptyBox} action={<Button size="sm" onClick={() => setTab('suggestions')}><UserPlus className="h-4 w-4" aria-hidden="true" /> Find people</Button>}>Send a friend request to members you know or share interests with.</EmptyState> },
    incoming: { items: lists.incoming, empty: <EmptyState icon={Inbox} title="No friend requests" className={emptyBox}>When someone sends you a request, it shows up here.</EmptyState> },
    outgoing: { items: lists.outgoing, empty: <EmptyState icon={Send} title="No pending requests" className={emptyBox}>Requests you send stay here until they're answered.</EmptyState> },
    suggestions: { items: lists.suggestions, empty: <EmptyState icon={Search} title="No suggestions right now" className={emptyBox} action={<Button size="sm" variant="outline" to="/app/explore">Explore the community</Button>}>Add interests to your profile to get better suggestions.</EmptyState> },
  };
  const view = views[tab];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Friends" description="Connect with members, accept requests and manage your friends." />
      <Tabs className="px-4 sm:px-0" label="Friend lists" value={tab} onChange={setTab} tabs={tabs} />
      {status === 'loading' && <ListSkeleton className="px-4 sm:px-0" />}
      {status === 'error' && <ErrorState message={error} onRetry={reload} />}
      {status === 'ready' && (view.items.length === 0 ? view.empty : (
        <ul className="space-y-3 px-4 sm:px-0">
          {view.items.map((m) => (
            <MemberCard
              key={m.id}
              member={m}
              onChange={changed}
              extra={m.requestedAt && <span className="block text-xs text-muted">{tab === 'incoming' ? 'Sent you a request' : 'Requested'} {timeAgo(m.requestedAt)}</span>}
            />
          ))}
        </ul>
      ))}
    </div>
  );
}
