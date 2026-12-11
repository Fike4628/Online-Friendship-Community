import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Briefcase, CalendarDays, Flag, Lock, MapPin, Pencil, Users } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Avatar } from '../../components/common/Avatar';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Skeleton } from '../../components/common/Skeleton';
import { Tabs } from '../../components/common/Tabs';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { ReportDialog } from '../../components/common/ReportDialog';
import { FriendButton } from '../../components/profile/FriendButton';
import { MemberCard } from '../../components/profile/MemberCard';
import { PostList } from '../../components/posts/PostList';
import { EditProfileModal } from './EditProfileModal';
import { useAuth } from '../../context/AuthContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { community } from '../../services/communityService';

const VISIBILITY = { community: 'All members', friends: 'Friends only', private: 'Only me' };

function FriendsTab({ username }) {
  const { token } = useAuth();
  const { status, data, error, reload, setData } = useResource(() => community.memberFriends(token, username), [username]);
  if (status === 'loading') return <ListSkeleton />;
  if (status === 'error') return <ErrorState message={error} onRetry={reload} />;
  if (data.friends.length === 0) return <EmptyState icon={Users} title="No friends to show" className="rounded-(--radius-card) border border-dashed border-border bg-white" />;
  return (
    <ul className="space-y-3 px-4 sm:px-0">
      {data.friends.map((f) => (
        <MemberCard key={f.id} member={f} onChange={(m) => setData((d) => ({ friends: d.friends.map((x) => (x.id === m.id ? m : x)) }))} />
      ))}
    </ul>
  );
}

/** A member's profile (/app/members/:username), or your own (/app/profile). */
export default function ProfilePage() {
  const { username: param } = useParams();
  const { token, user } = useAuth();
  const username = param ?? user.username;
  const { status, data, error, reload, setData } = useResource(() => community.profile(token, username), [username]);
  const [tab, setTab] = useState('posts');
  const [editing, setEditing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const member = data?.member;
  useDocumentTitle(member ? member.fullName : 'Profile');

  if (status === 'loading') {
    return (
      <Card className="mx-auto max-w-3xl p-6" role="status" aria-label="Loading profile">
        <div className="flex items-center gap-4"><Skeleton className="h-24 w-24 rounded-full" /><div className="flex-1 space-y-3"><Skeleton className="h-6 w-48" /><Skeleton className="h-4 w-32" /></div></div>
      </Card>
    );
  }
  if (status === 'error') return <div className="mx-auto max-w-3xl"><ErrorState title="We couldn't open this profile" message={error} onRetry={reload} /></div>;

  const self = member.friendship === 'self';
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card className="overflow-hidden rounded-none border-x-0 sm:rounded-(--radius-card) sm:border-x">
        <div className="h-24 bg-primary sm:h-32" aria-hidden="true" />
        <div className="px-4 pb-5 sm:px-6">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-3">
            <Avatar name={member.fullName} src={member.avatarUrl} size="xl" ring />
            <div className="flex flex-wrap gap-2">
              {self ? (
                <Button variant="outline" size="sm" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" aria-hidden="true" /> Edit profile</Button>
              ) : (
                <>
                  <FriendButton member={member} onChange={(friendship) => { setData((d) => ({ member: { ...d.member, friendship } })); reload({ quiet: true }); }} />
                  <Button variant="ghost" size="sm" onClick={() => setReporting(true)} aria-label={`Report ${member.fullName}`}><Flag className="h-4 w-4" aria-hidden="true" /></Button>
                </>
              )}
            </div>
          </div>
          <h1 className="mt-3 text-2xl font-bold text-ink">{member.fullName}</h1>
          <p className="text-sm text-muted">@{member.username}</p>
          {member.bio && <p className="mt-3 whitespace-pre-wrap text-ink">{member.bio}</p>}
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            {member.location && <li className="flex items-center gap-1.5"><MapPin className="h-4 w-4" aria-hidden="true" />{member.location}</li>}
            {member.occupation && <li className="flex items-center gap-1.5"><Briefcase className="h-4 w-4" aria-hidden="true" />{member.occupation}</li>}
            <li className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4" aria-hidden="true" />Joined {new Date(member.joinedAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</li>
            {self && <li className="flex items-center gap-1.5"><Lock className="h-4 w-4" aria-hidden="true" />Visible to: {VISIBILITY[member.visibility]}</li>}
          </ul>
          {member.interests.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">{member.interests.map((i) => <Badge key={i}>{i}</Badge>)}</div>
          )}
          {member.profileVisible && (
            <p className="mt-4 flex gap-5 text-sm">
              <span><strong className="text-ink">{member.friendCount}</strong> <span className="text-muted">friends</span></span>
              <span><strong className="text-ink">{member.postCount}</strong> <span className="text-muted">posts</span></span>
            </p>
          )}
        </div>
      </Card>

      {!member.profileVisible ? (
        <EmptyState icon={Lock} title="This profile is private" className="rounded-(--radius-card) border border-dashed border-border bg-white">
          {member.fullName} has limited who can see their posts and friends.
        </EmptyState>
      ) : (
        <>
          <Tabs className="px-4 sm:px-0" label="Profile sections" value={tab} onChange={setTab} tabs={[{ id: 'posts', label: 'Posts' }, { id: 'friends', label: 'Friends' }]} />
          {tab === 'posts' ? (
            <PostList
              reloadKey={username}
              load={(cursor) => community.memberPosts(token, username, cursor)}
              empty={<EmptyState title={self ? "You haven't posted yet" : 'No posts yet'} className="rounded-(--radius-card) border border-dashed border-border bg-white">{self ? 'Share something from the Home feed.' : `Posts by ${member.fullName} that you can see will appear here.`}</EmptyState>}
            />
          ) : (
            <FriendsTab username={username} />
          )}
        </>
      )}

      {self && editing && <EditProfileModal open member={member} onClose={() => setEditing(false)} onSaved={() => reload({ quiet: true })} />}
      {!self && <ReportDialog open={reporting} onClose={() => setReporting(false)} targetType="user" targetId={member.id} what={member.fullName} />}
    </div>
  );
}
