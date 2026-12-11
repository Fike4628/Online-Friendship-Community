import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw, Trash2 } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { PageHeader } from '../../components/common/PageHeader';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { FilterBar, ListBody, ReasonDialog, StatusBadge, Table, Td, shortDate, useAdminList } from '../../components/admin/AdminKit';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { admin } from '../../services/communityService';

/** Remove (with a reason that is sent to the owner) — shared by posts, groups and events. */
function useRemoval(remove, what, list) {
  const { token } = useAuth();
  const toast = useToast();
  const [target, setTarget] = useState(null);
  const dialog = (
    <ReasonDialog
      open={Boolean(target)}
      title={`Remove this ${what}?`}
      hint={`The ${what} is hidden from members and kept for review. The owner sees this reason.`}
      confirmLabel={`Remove ${what}`}
      onClose={() => setTarget(null)}
      onSubmit={async (reason) => {
        await remove(token, target.id, reason);
        toast.success(`The ${what} was removed.`);
        list.reload({ quiet: true });
      }}
    />
  );
  return [setTarget, dialog];
}

export function AdminPostsPage() {
  useDocumentTitle('Posts · Admin');
  const { token } = useAuth();
  const toast = useToast();
  const list = useAdminList(admin.posts, ['status']);
  const [remove, removeDialog] = useRemoval(admin.removePost, 'post', list);
  const [restoring, setRestoring] = useState(null);
  const [busy, setBusy] = useState(false);
  const removed = list.filters.status === 'removed';

  async function restore() {
    setBusy(true);
    try {
      await admin.restorePost(token, restoring.id);
      toast.success('Post restored.');
      list.reload({ quiet: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
      setRestoring(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader className="px-0" title="Posts" description="Review posts across the community, including group posts." />
      <FilterBar list={list} placeholder="Text or @username" selects={[{ key: 'status', label: 'Show', options: [['active', 'Visible posts'], ['removed', 'Removed posts']] }]} />
      <ListBody list={list} empty={removed ? 'No removed posts' : 'No posts'}>
        {(items) => (
          <ul className="space-y-3">
            {items.map((p) => (
              <Card as="li" key={p.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Link to={`/admin/users/${p.author.id}`} className="font-semibold text-ink hover:underline">{p.author.fullName}</Link>
                  <span className="text-muted">@{p.author.username}</span>
                  <Badge tone="neutral">{p.inGroup ? 'group post' : p.visibility}</Badge>
                  {p.openReports > 0 && <Badge tone="warning">{p.openReports} open report{p.openReports > 1 ? 's' : ''}</Badge>}
                  <span className="ml-auto text-xs text-muted">{shortDate(p.createdAt)}</span>
                </div>
                <p className="mt-2 line-clamp-4 whitespace-pre-wrap break-words text-sm text-ink">{p.body || <span className="text-muted">(photo only)</span>}</p>
                {p.images.length > 0 && (
                  <div className="mt-2 flex gap-2">{p.images.map((src) => <img key={src} src={src} alt="" className="h-16 w-16 rounded-lg object-cover" loading="lazy" />)}</div>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {p.removedAt ? (
                    <>
                      <span className="text-xs text-danger">Removed {shortDate(p.removedAt)}{p.removedBy && ` by @${p.removedBy}`}</span>
                      <Button size="sm" variant="outline" onClick={() => setRestoring(p)}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Restore</Button>
                    </>
                  ) : (
                    <>
                      <Button size="sm" variant="ghost" to={`/app/posts/${p.id}`}>Open</Button>
                      <Button size="sm" variant="outline" className="text-danger" onClick={() => remove(p)}><Trash2 className="h-4 w-4" aria-hidden="true" /> Remove</Button>
                    </>
                  )}
                </div>
              </Card>
            ))}
          </ul>
        )}
      </ListBody>
      {removeDialog}
      <ConfirmDialog open={Boolean(restoring)} title="Restore this post?" message="It becomes visible again to the people it was shared with." confirmLabel="Restore" loading={busy} onCancel={() => setRestoring(null)} onConfirm={restore} />
    </div>
  );
}

export function AdminGroupsPage() {
  useDocumentTitle('Groups · Admin');
  const list = useAdminList(admin.groups);
  const [remove, removeDialog] = useRemoval(admin.removeGroup, 'group', list);
  return (
    <div className="space-y-4">
      <PageHeader className="px-0" title="Groups" />
      <FilterBar list={list} placeholder="Group name or description" />
      <ListBody list={list} empty="No groups">
        {(items) => (
          <Table head={['Group', 'Owner', 'Members', 'Posts', 'Created', '']}>
            {items.map((g) => (
              <tr key={g.id}>
                <Td><Link to={`/app/groups/${g.id}`} className="font-semibold text-ink hover:underline">{g.name}</Link><span className="block text-xs text-muted">{g.privacy} · {g.category}</span></Td>
                <Td><Link to={`/admin/users/${g.owner.id}`} className="text-primary hover:underline">@{g.owner.username}</Link></Td>
                <Td>{g.memberCount}</Td>
                <Td>{g.postCount}</Td>
                <Td className="whitespace-nowrap text-xs text-muted">{shortDate(g.createdAt)}</Td>
                <Td><Button size="sm" variant="outline" className="text-danger" onClick={() => remove(g)} aria-label={`Remove ${g.name}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button></Td>
              </tr>
            ))}
          </Table>
        )}
      </ListBody>
      {removeDialog}
    </div>
  );
}

export function AdminEventsPage() {
  useDocumentTitle('Events · Admin');
  const list = useAdminList(admin.events);
  const [remove, removeDialog] = useRemoval(admin.removeEvent, 'event', list);
  return (
    <div className="space-y-4">
      <PageHeader className="px-0" title="Events" />
      <FilterBar list={list} placeholder="Event title or description" />
      <ListBody list={list} empty="No events">
        {(items) => (
          <Table head={['Event', 'Organiser', 'Starts', 'Going', 'Status', '']}>
            {items.map((e) => (
              <tr key={e.id}>
                <Td><Link to={`/app/events/${e.id}`} className="font-semibold text-ink hover:underline">{e.title}</Link><span className="block text-xs text-muted">{[e.location, e.isOnline && 'Online'].filter(Boolean).join(' · ')}</span></Td>
                <Td><Link to={`/admin/users/${e.organizer.id}`} className="text-primary hover:underline">@{e.organizer.username}</Link></Td>
                <Td className="whitespace-nowrap text-xs">{shortDate(e.startsAt)}</Td>
                <Td>{e.attendeeCount}{e.capacity && ` / ${e.capacity}`}</Td>
                <Td><StatusBadge value={e.status} /></Td>
                <Td><Button size="sm" variant="outline" className="text-danger" onClick={() => remove(e)} aria-label={`Remove ${e.title}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button></Td>
              </tr>
            ))}
          </Table>
        )}
      </ListBody>
      {removeDialog}
    </div>
  );
}
