import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Flag, Globe2, Lock, LogOut, MoreHorizontal, Pencil, ShieldCheck, Trash2, UserMinus, UsersRound } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Avatar } from '../../components/common/Avatar';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Tabs } from '../../components/common/Tabs';
import { Skeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ReportDialog } from '../../components/common/ReportDialog';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { PostList } from '../../components/posts/PostList';
import { PostEditorModal } from '../../components/posts/PostEditorModal';
import { GroupFormModal } from '../../components/groups/GroupFormModal';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { community } from '../../services/communityService';
import { timeAgo } from '../../utils/time';

function Members({ group, status: listStatus, manage }) {
  const { token, user } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const [removing, setRemoving] = useState(null);
  const { status, data, error, reload } = useResource(() => community.groupMembers(token, group.id, listStatus), [group.id, listStatus]);
  const isOwner = group.membership?.role === 'owner';

  async function act(key, fn, done) {
    setBusy(key);
    try {
      await fn();
      if (done) toast.success(done);
      await reload({ quiet: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
      setRemoving(null);
    }
  }

  if (status === 'loading') return <ListSkeleton />;
  if (status === 'error') return <ErrorState message={error} onRetry={reload} />;
  if (data.members.length === 0) {
    return <EmptyState icon={UsersRound} title={listStatus === 'pending' ? 'No join requests' : 'No members yet'} className="rounded-(--radius-card) border border-dashed border-border bg-white" />;
  }
  return (
    <ul className="space-y-2 px-4 sm:px-0">
      {data.members.map((m) => (
        <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-white p-3">
          <Link to={`/app/members/${m.username}`} className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar name={m.fullName} src={m.avatarUrl} size="sm" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-ink hover:underline">{m.fullName}</span>
              <span className="block truncate text-xs text-muted">@{m.username} · {listStatus === 'pending' ? 'asked' : 'joined'} {timeAgo(m.joinedAt)}</span>
            </span>
          </Link>
          {m.role !== 'member' && <Badge tone={m.role === 'owner' ? 'accent' : 'primary'}>{m.role === 'owner' ? 'Owner' : 'Admin'}</Badge>}
          {manage && m.id !== user.id && m.role !== 'owner' && (
            <div className="flex flex-wrap gap-2">
              {listStatus === 'pending' && (
                <Button size="sm" loading={busy === `a${m.id}`} onClick={() => act(`a${m.id}`, () => community.approveMember(token, group.id, m.id), `${m.fullName} can now join in.`)}>
                  <Check className="h-4 w-4" aria-hidden="true" /> Approve
                </Button>
              )}
              {listStatus === 'active' && isOwner && (
                <Button size="sm" variant="outline" loading={busy === `r${m.id}`} onClick={() => act(`r${m.id}`, () => community.setMemberRole(token, group.id, m.id, m.role === 'admin' ? 'member' : 'admin'), m.role === 'admin' ? 'Admin role removed.' : `${m.fullName} is now a group admin.`)}>
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" /> {m.role === 'admin' ? 'Remove admin' : 'Make admin'}
                </Button>
              )}
              {(isOwner || m.role === 'member') && (
                <Button size="sm" variant="ghost" onClick={() => setRemoving(m)} aria-label={listStatus === 'pending' ? `Decline ${m.fullName}` : `Remove ${m.fullName}`}>
                  <UserMinus className="h-4 w-4" aria-hidden="true" /> {listStatus === 'pending' ? 'Decline' : 'Remove'}
                </Button>
              )}
            </div>
          )}
        </li>
      ))}
      <ConfirmDialog
        open={Boolean(removing)}
        title={listStatus === 'pending' ? 'Decline request?' : `Remove ${removing?.fullName}?`}
        message={listStatus === 'pending' ? 'They can ask to join again later.' : 'They will lose access to the group. They can ask to join again.'}
        confirmLabel={listStatus === 'pending' ? 'Decline' : 'Remove'}
        loading={busy === 'remove'}
        onCancel={() => setRemoving(null)}
        onConfirm={() => act('remove', () => community.removeMember(token, group.id, removing.id))}
      />
    </ul>
  );
}

/** One group: discussion, members, and management for its owner and admins. */
export default function GroupDetailPage() {
  const { groupId } = useParams();
  const { token } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { status, data, error, reload, setData } = useResource(() => community.group(token, groupId), [groupId]);
  const [busy, setBusy] = useState('');
  const [composing, setComposing] = useState(false);
  const [newPost, setNewPost] = useState(null);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const group = data?.group;
  useDocumentTitle(group?.name ?? 'Group');

  if (status === 'loading') return <Card className="p-6" role="status" aria-label="Loading group"><Skeleton className="h-8 w-60" /><Skeleton className="mt-3 h-4 w-96 max-w-full" /></Card>;
  if (status === 'error') return <ErrorState title="We couldn't open this group" message={error} onRetry={reload} />;

  const m = group.membership;
  const active = m?.status === 'active';
  const manage = active && ['owner', 'admin'].includes(m.role);
  const tabs = [
    { id: 'posts', label: 'Discussion' },
    { id: 'members', label: 'Members' },
    ...(manage && group.privacy === 'private' ? [{ id: 'requests', label: 'Join requests' }] : []),
    { id: 'about', label: 'About' },
  ];
  const tab = tabs.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'posts';

  async function act(key, fn, done) {
    setBusy(key);
    try {
      await fn();
      if (done) toast.success(done);
      await reload({ quiet: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
      setConfirm('');
    }
  }

  async function removeGroup() {
    setBusy('delete');
    try {
      await community.deleteGroup(token, group.id);
      toast.success('Group deleted.');
      navigate('/app/groups', { replace: true });
    } catch (err) {
      toast.error(err.message);
      setBusy('');
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/app/groups" className="ml-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-primary sm:ml-0"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> All groups</Link>
      <Card className="overflow-hidden rounded-none border-x-0 sm:rounded-(--radius-card) sm:border-x">
        <div className="bg-primary px-4 py-6 text-white sm:px-6">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-secondary">
            {group.privacy === 'private' ? <Lock className="h-3.5 w-3.5" aria-hidden="true" /> : <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />}
            {group.privacy === 'private' ? 'Private group' : 'Public group'} · {group.category}
          </p>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">{group.name}</h1>
          <p className="mt-1 text-sm text-white/80">{group.memberCount} {group.memberCount === 1 ? 'member' : 'members'} · created by {group.owner.fullName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-6">
          {!m && (
            <Button variant="accent" loading={busy === 'join'} onClick={() => act('join', () => community.joinGroup(token, group.id), group.privacy === 'private' ? 'Request sent. A group admin will review it.' : `Welcome to ${group.name}!`)}>
              {group.privacy === 'private' ? 'Ask to join' : 'Join group'}
            </Button>
          )}
          {m?.status === 'pending' && (
            <>
              <Badge tone="warning">Waiting for approval</Badge>
              <Button size="sm" variant="outline" loading={busy === 'leave'} onClick={() => act('leave', () => community.leaveGroup(token, group.id), 'Request withdrawn.')}>Withdraw request</Button>
            </>
          )}
          {active && <Badge tone="success">{m.role === 'owner' ? 'You own this group' : m.role === 'admin' ? 'You are an admin' : 'Member'}</Badge>}
          {active && <Button size="sm" onClick={() => setComposing(true)}>Write a post</Button>}
          <div className="relative ml-auto">
            <Button size="icon" variant="ghost" onClick={() => setMenu((o) => !o)} aria-haspopup="menu" aria-expanded={menu} aria-label="Group options"><MoreHorizontal className="h-5 w-5" /></Button>
            {menu && (
              <div role="menu" className="absolute right-0 top-11 z-20 w-48 overflow-hidden rounded-xl border border-border bg-white py-1 shadow-lg" onClick={() => setMenu(false)}>
                {manage && <button role="menuitem" onClick={() => setEditing(true)} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-50"><Pencil className="h-4 w-4 text-muted" aria-hidden="true" /> Edit group</button>}
                {active && m.role !== 'owner' && <button role="menuitem" onClick={() => setConfirm('leave')} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-50"><LogOut className="h-4 w-4 text-muted" aria-hidden="true" /> Leave group</button>}
                {m?.role !== 'owner' && <button role="menuitem" onClick={() => setReporting(true)} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-50"><Flag className="h-4 w-4 text-muted" aria-hidden="true" /> Report group</button>}
                {m?.role === 'owner' && <button role="menuitem" onClick={() => setConfirm('delete')} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-danger hover:bg-danger-soft"><Trash2 className="h-4 w-4" aria-hidden="true" /> Delete group</button>}
              </div>
            )}
          </div>
        </div>
      </Card>

      <Tabs className="px-4 sm:px-0" label="Group sections" value={tab} onChange={(t) => setParams(t === 'posts' ? {} : { tab: t }, { replace: true })} tabs={tabs} />

      {tab === 'posts' && (active ? (
        <PostList
          reloadKey={group.id}
          newPost={newPost}
          load={(cursor) => community.groupPosts(token, group.id, cursor)}
          empty={<EmptyState title="No posts yet" className="rounded-(--radius-card) border border-dashed border-border bg-white" action={<Button size="sm" onClick={() => setComposing(true)}>Start the discussion</Button>}>Be the first to post in this group.</EmptyState>}
        />
      ) : (
        <EmptyState icon={Lock} title={m?.status === 'pending' ? 'Waiting for approval' : 'Join to see the discussion'} className="rounded-(--radius-card) border border-dashed border-border bg-white">
          Only group members can read and write posts here.
        </EmptyState>
      ))}
      {tab === 'members' && (group.privacy === 'private' && !active
        ? <EmptyState icon={Lock} title="Members are private" className="rounded-(--radius-card) border border-dashed border-border bg-white">Join this group to see who is in it.</EmptyState>
        : <Members group={group} status="active" manage={manage} />)}
      {tab === 'requests' && <Members group={group} status="pending" manage={manage} />}
      {tab === 'about' && (
        <Card className="space-y-3 p-5">
          <h2 className="font-semibold text-ink">About this group</h2>
          <p className="whitespace-pre-wrap text-sm text-ink">{group.description || 'No description yet.'}</p>
          <p className="text-sm text-muted">Created {new Date(group.createdAt).toLocaleDateString('en-US', { dateStyle: 'long' })} by <Link className="font-medium text-primary hover:underline" to={`/app/members/${group.owner.username}`}>{group.owner.fullName}</Link>.</p>
          <p className="text-sm text-muted">Community rules apply in every group. <Link to="/rules" className="font-medium text-primary hover:underline">Read the rules</Link>.</p>
        </Card>
      )}

      <PostEditorModal
        open={composing}
        onClose={() => setComposing(false)}
        groupName={group.name}
        onSubmit={async (values, onProgress) => {
          const { post } = await community.createGroupPost(token, group.id, values, onProgress);
          setNewPost(post);
          if (tab !== 'posts') setParams({}, { replace: true });
          toast.success('Posted to the group.');
        }}
      />
      {editing && <GroupFormModal open group={group} onClose={() => setEditing(false)} onSaved={(g) => { setData({ group: g }); toast.success('Group updated.'); }} />}
      <ReportDialog open={reporting} onClose={() => setReporting(false)} targetType="group" targetId={group.id} what="this group" />
      <ConfirmDialog
        open={confirm === 'leave'}
        title={`Leave ${group.name}?`}
        message={group.privacy === 'private' ? 'You will need approval to join again.' : 'You can join again at any time.'}
        confirmLabel="Leave"
        loading={busy === 'leave'}
        onCancel={() => setConfirm('')}
        onConfirm={() => act('leave', () => community.leaveGroup(token, group.id), 'You left the group.')}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title="Delete this group?"
        message="The group and its posts will be removed for everyone. This can't be undone."
        loading={busy === 'delete'}
        onCancel={() => setConfirm('')}
        onConfirm={removeGroup}
      />
    </div>
  );
}
