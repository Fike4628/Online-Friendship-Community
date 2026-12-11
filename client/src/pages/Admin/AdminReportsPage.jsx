import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Gavel } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Alert } from '../../components/common/Alert';
import { PageHeader } from '../../components/common/PageHeader';
import { TextArea } from '../../components/forms/TextField';
import { REPORT_REASONS } from '../../components/common/ReportDialog';
import { FilterBar, ListBody, StatusBadge, shortDate, useAdminList } from '../../components/admin/AdminKit';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { admin } from '../../services/communityService';
import { cn } from '../../utils/cn';

const reasonLabel = Object.fromEntries(REPORT_REASONS);
const ACTIONS = {
  dismiss: ['Dismiss', 'Nothing breaks the rules. The report is closed.'],
  remove_content: ['Remove the content', 'Hidden from members and kept for review. The owner is told why.'],
  warn_user: ['Warn the member', 'They get a warning notification with your note.'],
  suspend_user: ['Suspend the member', 'Signed out at once and blocked until an admin lifts it.'],
};
const where = (r) => {
  if (r.targetType === 'post') return `/app/posts/${r.targetId}`;
  if (r.targetType === 'group') return `/app/groups/${r.targetId}`;
  if (r.targetType === 'event') return `/app/events/${r.targetId}`;
  return null;
};

function ResolveDialog({ report, onClose, onDone }) {
  const { token, user } = useAuth();
  const [action, setAction] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const allowed = Object.keys(ACTIONS).filter((a) =>
    (a !== 'remove_content' || report.targetType !== 'user') && (a !== 'suspend_user' || user.role === 'admin') && (!a.endsWith('_user') || report.targetUser));

  async function submit(e) {
    e.preventDefault();
    if (!action) return setError('Choose an action.');
    setBusy(true);
    setError('');
    try {
      await admin.resolveReport(token, report.id, { action, note: note.trim() || undefined });
      onDone(action === 'dismiss' ? 'Report dismissed.' : 'Report resolved. The reporter was told.');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={`Review report #${report.id}`}
      footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" form="resolve-form" loading={busy}>Apply</Button></div>}
    >
      <form id="resolve-form" onSubmit={submit} className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium text-ink">What should happen?</legend>
          {allowed.map((a) => (
            <label key={a} className="flex cursor-pointer gap-3 rounded-xl border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
              <input type="radio" name="action" checked={action === a} onChange={() => setAction(a)} className="mt-1 accent-[#0f3d2e]" />
              <span><span className="block text-sm font-semibold text-ink">{ACTIONS[a][0]}</span><span className="text-xs text-muted">{ACTIONS[a][1]}</span></span>
            </label>
          ))}
        </fieldset>
        <TextArea label="Note (optional)" hint="Shown to the member for removals and warnings; stored with the report." value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
        {error && <Alert tone="danger">{error}</Alert>}
      </form>
    </Modal>
  );
}

export default function AdminReportsPage() {
  useDocumentTitle('Reports · Admin');
  const toast = useToast();
  const list = useAdminList(admin.reports, ['status', 'type']);
  const [reviewing, setReviewing] = useState(null);

  return (
    <div className="space-y-4">
      <PageHeader className="px-0" title="Reports" description="Content and members reported by the community. Handling a report closes every open report about the same thing." />
      <FilterBar
        list={list}
        search={false}
        selects={[
          { key: 'status', label: 'Status', options: [['open', 'Open'], ['resolved', 'Resolved'], ['dismissed', 'Dismissed']] },
          { key: 'type', label: 'Type', options: [['post', 'Posts'], ['comment', 'Comments'], ['user', 'Members'], ['group', 'Groups'], ['event', 'Events'], ['message', 'Messages']] },
        ]}
      />
      <ListBody list={list} empty="No reports">
        {(items) => (
          <ul className="space-y-3">
            {items.map((r) => {
              const link = where(r);
              const s = r.snapshot ?? {};
              return (
                <Card as="li" key={r.id} className={cn('p-4', r.status === 'open' && 'border-warning/40')}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">#{r.id} · {reasonLabel[r.reason] ?? r.reason}</span>
                    <StatusBadge value={r.status} />
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-muted">{r.targetType}</span>
                    <span className="ml-auto text-xs text-muted">{shortDate(r.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    Reported by {r.reporter ? <Link to={`/admin/users/${r.reporter.id}`} className="font-medium text-primary hover:underline">@{r.reporter.username}</Link> : 'a deleted account'}
                    {r.targetUser && <> · about <Link to={`/admin/users/${r.targetUser.id}`} className="font-medium text-primary hover:underline">@{r.targetUser.username}</Link> ({r.targetUser.status})</>}
                  </p>
                  {r.details && <p className="mt-2 text-sm text-ink">“{r.details}”</p>}
                  <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">Reported content (copy taken at report time)</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-ink">{s.body ?? s.name ?? s.title ?? s.fullName ?? '—'}</p>
                    {(s.description || s.bio) && <p className="mt-1 text-muted">{s.description ?? s.bio}</p>}
                    {s.images > 0 && <p className="mt-1 text-xs text-muted">{s.images} image(s)</p>}
                    {link && <Link to={link} className="mt-2 inline-block text-xs font-semibold text-primary hover:underline">Open it in the community</Link>}
                  </div>
                  {r.status === 'open' ? (
                    <Button size="sm" className="mt-3" onClick={() => setReviewing(r)}><Gavel className="h-4 w-4" aria-hidden="true" /> Review</Button>
                  ) : (
                    <p className="mt-3 text-xs text-muted">{r.actionTaken?.replace(/_/g, ' ')} by @{r.resolvedBy} · {shortDate(r.resolvedAt)}{r.resolutionNote && ` — “${r.resolutionNote}”`}</p>
                  )}
                </Card>
              );
            })}
          </ul>
        )}
      </ListBody>
      {reviewing && <ResolveDialog report={reviewing} onClose={() => setReviewing(null)} onDone={(msg) => { setReviewing(null); toast.success(msg); list.reload({ quiet: true }); }} />}
    </div>
  );
}
