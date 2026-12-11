import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ImageOff, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Avatar } from '../../components/common/Avatar';
import { Button } from '../../components/common/Button';
import { Alert } from '../../components/common/Alert';
import { Badge } from '../../components/common/Badge';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { ReasonDialog, StatusBadge, shortDate } from '../../components/admin/AdminKit';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { admin } from '../../services/communityService';
import { formatMoney } from '../../utils/format';

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-2 py-2 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-ink">{children}</dd>
    </div>
  );
}

export default function AdminUserPage() {
  const { userId } = useParams();
  const { token, user: me } = useAuth();
  const toast = useToast();
  const { status, data, error, reload } = useResource(() => admin.user(token, userId), [userId]);
  const [dialog, setDialog] = useState('');
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState('');
  const u = data?.user;
  useDocumentTitle(u ? `${u.fullName} · Admin` : 'Member · Admin');

  if (status === 'loading') return <ListSkeleton rows={3} />;
  if (status === 'error') return <ErrorState className="px-0" message={error} onRetry={reload} />;

  const isAdmin = me.role === 'admin';
  const self = u.id === me.id;
  const done = (msg) => { toast.success(msg); reload({ quiet: true }); };

  async function run(fn, msg) {
    setBusy(true);
    try {
      await fn();
      done(msg);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
      setDialog('');
    }
  }

  return (
    <div className="space-y-4">
      <Link to="/admin/users" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-primary"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> All members</Link>
      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={u.fullName} src={u.avatarUrl} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-ink">{u.fullName}</h1>
            <p className="text-sm text-muted">@{u.username}</p>
            <div className="mt-2 flex flex-wrap gap-1.5"><StatusBadge value={u.status} /><StatusBadge value={u.role} />{u.counts.warnings > 0 && <Badge tone="warning">{u.counts.warnings} warning{u.counts.warnings > 1 ? 's' : ''}</Badge>}</div>
          </div>
          {!self && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setDialog('warn')}><AlertTriangle className="h-4 w-4" aria-hidden="true" /> Warn</Button>
              {u.avatarUrl && <Button variant="outline" size="sm" onClick={() => setDialog('photo')}><ImageOff className="h-4 w-4" aria-hidden="true" /> Remove photo</Button>}
              {isAdmin && u.status !== 'suspended' && u.role !== 'admin' && <Button variant="danger" size="sm" onClick={() => setDialog('suspend')}><UserX className="h-4 w-4" aria-hidden="true" /> Suspend</Button>}
              {isAdmin && u.status === 'suspended' && <Button variant="success" size="sm" onClick={() => setDialog('activate')}><UserCheck className="h-4 w-4" aria-hidden="true" /> Lift suspension</Button>}
            </div>
          )}
        </div>
        {u.status === 'suspended' && <Alert tone="danger" className="mt-4" title={`Suspended ${shortDate(u.suspendedAt)}`}>{u.suspensionReason}</Alert>}
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold text-ink">Account and verification</h2>
          <dl className="mt-2 divide-y divide-border">
            <Row label="Email">{u.email ?? '—'} {u.email && <Badge tone={u.emailVerified ? 'success' : 'warning'}>{u.emailVerified ? 'Verified' : 'Not verified'}</Badge>}</Row>
            <Row label="Phone">{u.phone ?? '—'} {u.phone && <Badge tone={u.phoneVerified ? 'success' : 'warning'}>{u.phoneVerified ? 'Verified' : 'Not verified'}</Badge>}</Row>
            <Row label="Joined">{shortDate(u.createdAt)}</Row>
            <Row label="Last sign-in">{shortDate(u.lastLoginAt)}</Row>
            <Row label="Onboarded">{u.onboarded ? 'Yes' : 'No'}</Row>
            <Row label="Activity">{u.counts.posts} posts · {u.counts.friends} friends · {u.counts.reportsAgainst} reports against</Row>
            {u.profile.bio && <Row label="Bio">{u.profile.bio}</Row>}
          </dl>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold text-ink">Membership payments</h2>
          {!u.payments ? <p className="mt-2 text-sm text-muted">Payment records are visible to administrators only.</p> : u.payments.length === 0 ? <p className="mt-2 text-sm text-muted">No payments yet.</p> : (
            <ul className="mt-2 divide-y divide-border">
              {u.payments.map((p) => (
                <li key={p.reference} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span><span className="font-mono text-xs">{p.reference}</span><span className="block text-xs text-muted">{p.method} · {shortDate(p.createdAt)}</span></span>
                  <span className="flex items-center gap-2">{formatMoney(Number(p.amount), p.currency)}<StatusBadge value={p.status} /></span>
                </li>
              ))}
            </ul>
          )}
          {isAdmin && !self && (
            <div className="mt-5 border-t border-border pt-4">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-ink"><ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" /> Role</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                <label className="sr-only" htmlFor="role">Role</label>
                <select id="role" value={role || u.role} onChange={(e) => setRole(e.target.value)} className="h-10 rounded-xl border border-border bg-white px-3 text-sm">
                  <option value="member">Member</option><option value="moderator">Moderator</option><option value="admin">Administrator</option>
                </select>
                <Button size="sm" disabled={!role || role === u.role} onClick={() => setDialog('role')}>Change role</Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="font-semibold text-ink">Recent activity</h2>
        {u.activity.length === 0 ? <p className="mt-2 text-sm text-muted">No recorded activity.</p> : (
          <ul className="mt-2 divide-y divide-border">
            {u.activity.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <span><span className="font-mono text-xs text-ink">{a.action}</span>{a.actor && a.actor !== u.username && <span className="text-xs text-muted"> by @{a.actor}</span>}</span>
                <span className="text-xs text-muted">{shortDate(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ReasonDialog open={dialog === 'warn'} title={`Warn ${u.fullName}`} label="Message to the member" hint="They see this in their notifications." confirmLabel="Send warning" danger={false} onClose={() => setDialog('')} onSubmit={(m) => admin.warn(token, u.id, m).then(() => done('Warning sent.'))} />
      <ReasonDialog open={dialog === 'photo'} title={`Remove ${u.fullName}'s profile photo`} hint="The photo is deleted and the member sees this reason in their notifications." confirmLabel="Remove photo" onClose={() => setDialog('')} onSubmit={(r) => admin.removePhoto(token, u.id, r).then(() => done('Photo removed.'))} />
      <ReasonDialog open={dialog === 'suspend'} title={`Suspend ${u.fullName}?`} hint="They are signed out at once and cannot sign in until the suspension is lifted. The reason is recorded in the audit log." confirmLabel="Suspend account" onClose={() => setDialog('')} onSubmit={(r) => admin.suspend(token, u.id, r).then(() => done('Account suspended.'))} />
      <ConfirmDialog open={dialog === 'activate'} title="Lift the suspension?" message="The account returns to the step its verification and payment allow." confirmLabel="Lift suspension" loading={busy} onCancel={() => setDialog('')} onConfirm={() => run(() => admin.activate(token, u.id), 'Suspension lifted.')} />
      <ConfirmDialog open={dialog === 'role'} title={`Make ${u.fullName} ${role === 'admin' ? 'an administrator' : role === 'moderator' ? 'a moderator' : 'a regular member'}?`} message="Their access changes immediately." confirmLabel="Change role" loading={busy} onCancel={() => setDialog('')} onConfirm={() => run(() => admin.setRole(token, u.id, role).then(() => setRole('')), 'Role changed.')} />
    </div>
  );
}
