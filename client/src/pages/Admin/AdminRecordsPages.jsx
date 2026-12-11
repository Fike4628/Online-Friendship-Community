import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { FilterBar, ListBody, ReasonDialog, StatusBadge, Table, Td, shortDate, useAdminList } from '../../components/admin/AdminKit';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { admin } from '../../services/communityService';
import { formatMoney } from '../../utils/format';

const METHOD_LABEL = { cbe: 'CBE', telebirr: 'telebirr', mobile_money: 'Mobile money', bank: 'Bank', card: 'Card' };

/**
 * Membership payments (administrators only). Provider payments are confirmed by the provider.
 * Bank and telebirr transfers ("manual") wait here until an administrator has checked the money
 * arrived and approves them; approval is what activates the membership.
 */
export function AdminPaymentsPage() {
  useDocumentTitle('Payments · Admin');
  const { token } = useAuth();
  const toast = useToast();
  const list = useAdminList(admin.payments, ['status']);
  const [approving, setApproving] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [busy, setBusy] = useState(false);

  async function approve() {
    setBusy(true);
    try {
      await admin.approvePayment(token, approving.reference);
      toast.success(`Approved. @${approving.member.username} can now enter the community.`);
      setApproving(null);
      list.reload({ quiet: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        className="px-0"
        title="Membership payments"
        description="Check each CBE or telebirr transfer in the bank or telebirr record before approving it. A membership activates only after approval (or, for provider payments, the provider's confirmation)."
      />
      <FilterBar list={list} placeholder="Reference, transaction ID, sender or @username" selects={[{ key: 'status', label: 'Status', options: [['pending', 'Pending'], ['confirmed', 'Confirmed'], ['failed', 'Failed / rejected'], ['refunded', 'Refunded']] }]} />
      <ListBody list={list} empty="No payments">
        {(items) => (
          <Table head={['Member', 'Transfer', 'Amount', 'Status', 'Submitted', '']}>
            {items.map((p) => (
              <tr key={p.reference}>
                <Td>
                  <Link to={`/admin/users/${p.member.id}`} className="font-medium text-primary hover:underline">{p.member.fullName}</Link>
                  <span className="block text-xs text-muted">@{p.member.username}</span>
                </Td>
                <Td className="text-xs">
                  <span className="font-semibold text-ink">{METHOD_LABEL[p.method] ?? p.method}</span>
                  {p.manual ? (
                    <>
                      <span className="block break-all font-mono text-ink" title="Transaction ID">{p.transactionId}</span>
                      <span className="block text-muted">From {p.payerName}{p.payerAccount ? ` · ${p.payerAccount}` : ''}</span>
                    </>
                  ) : (
                    <span className="block text-muted">{p.provider}</span>
                  )}
                  <span className="block font-mono text-muted">{p.reference}</span>
                </Td>
                <Td className="whitespace-nowrap">{formatMoney(Number(p.amount), p.currency)}</Td>
                <Td>
                  <StatusBadge value={p.status} />
                  {p.failureReason && <span className="mt-1 block max-w-48 text-xs text-danger">{p.failureReason}</span>}
                  {p.reviewedBy && <span className="mt-1 block text-xs text-muted">by @{p.reviewedBy} {shortDate(p.reviewedAt)}</span>}
                </Td>
                <Td className="whitespace-nowrap text-xs text-muted">{shortDate(p.createdAt)}</Td>
                <Td>
                  {p.manual && p.status === 'pending' && (
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => setApproving(p)} aria-label={`Approve payment ${p.transactionId}`}><Check className="h-4 w-4" aria-hidden="true" /> Approve</Button>
                      <Button size="sm" variant="outline" onClick={() => setRejecting(p)} aria-label={`Reject payment ${p.transactionId}`}><X className="h-4 w-4" aria-hidden="true" /> Reject</Button>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </ListBody>

      <Modal
        open={Boolean(approving)}
        onClose={() => !busy && setApproving(null)}
        title="Approve this payment?"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setApproving(null)} disabled={busy}>Cancel</Button>
            <Button onClick={approve} loading={busy}>Approve and activate</Button>
          </div>
        }
      >
        {approving && (
          <div className="space-y-2 text-sm text-muted">
            <p>Approve only after you have found this transfer in the {METHOD_LABEL[approving.method]} record:</p>
            <dl className="rounded-lg border border-border p-3 text-ink">
              <div className="flex justify-between gap-3"><dt className="text-muted">Transaction ID</dt><dd className="break-all font-mono">{approving.transactionId}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Sender</dt><dd>{approving.payerName}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Amount</dt><dd>{formatMoney(Number(approving.amount), approving.currency)}</dd></div>
            </dl>
            <p>@{approving.member.username}'s membership will be activated.</p>
          </div>
        )}
      </Modal>
      <ReasonDialog
        open={Boolean(rejecting)}
        title="Reject this payment"
        hint="The member sees this reason and can submit the payment again."
        confirmLabel="Reject payment"
        onClose={() => setRejecting(null)}
        onSubmit={async (reason) => {
          await admin.rejectPayment(token, rejecting.reference, reason);
          toast.success('Payment rejected. The member can submit again.');
          list.reload({ quiet: true });
        }}
      />
    </div>
  );
}

/** Append-only audit log (administrators only). */
export function AdminAuditPage() {
  useDocumentTitle('Audit log · Admin');
  const list = useAdminList(admin.audit, ['actor']);
  return (
    <div className="space-y-4">
      <PageHeader className="px-0" title="Audit log" description="Every important account and administrative action. Entries cannot be edited or deleted." />
      <FilterBar list={list} placeholder="Action (e.g. user.suspended) or resource" selects={[]} />
      {list.filters.actor && (
        <p className="text-sm text-muted">Showing actions by @{list.filters.actor}. <button className="font-semibold text-primary hover:underline" onClick={() => list.set({ actor: '' })}>Show everyone</button></p>
      )}
      <ListBody list={list} empty="No entries">
        {(items) => (
          <Table head={['When', 'Action', 'By', 'Resource', 'Details']}>
            {items.map((a) => (
              <tr key={a.id}>
                <Td className="whitespace-nowrap text-xs text-muted">{shortDate(a.createdAt)}</Td>
                <Td className="font-mono text-xs text-ink">{a.action}{a.result !== 'success' && <span className="ml-1 text-danger">({a.result})</span>}</Td>
                <Td>{a.actor ? <button className="text-primary hover:underline" onClick={() => list.set({ actor: a.actor })}>@{a.actor}</button> : <span className="text-xs text-muted">system</span>}</Td>
                <Td className="text-xs">
                  {a.resourceType === 'user' && a.resourceId ? <Link to={`/admin/users/${a.resourceId}`} className="text-primary hover:underline">user</Link> : a.resourceType}
                  {a.resourceType !== 'user' && a.resourceId && <span className="block max-w-40 truncate font-mono text-muted" title={a.resourceId}>{a.resourceId}</span>}
                </Td>
                <Td className="max-w-xs text-xs text-muted"><span className="line-clamp-3 break-words">{a.details && Object.keys(a.details).length ? JSON.stringify(a.details) : '—'}</span></Td>
              </tr>
            ))}
          </Table>
        )}
      </ListBody>
    </div>
  );
}
