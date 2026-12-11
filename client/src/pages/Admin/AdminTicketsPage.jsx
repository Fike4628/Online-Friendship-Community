import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Reply, XCircle } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Alert } from '../../components/common/Alert';
import { PageHeader } from '../../components/common/PageHeader';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { TextArea } from '../../components/forms/TextField';
import { TICKET_CATEGORIES } from '../../components/support/SupportForm';
import { FilterBar, ListBody, StatusBadge, shortDate, useAdminList } from '../../components/admin/AdminKit';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { admin } from '../../services/communityService';

const topic = (c) => TICKET_CATEGORIES.find((t) => t.value === c)?.label ?? c;

function ReplyDialog({ ticket, onClose, onDone }) {
  const { token } = useAuth();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (text.trim().length < 2) return setError('Write a reply first.');
    setBusy(true);
    setError('');
    try {
      const { ticket: t } = await admin.replyTicket(token, ticket.id, text.trim());
      onDone(t.replyDelivery === 'email' ? 'Reply sent by email.' : 'Reply saved. The member sees it in Help & support.');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={busy ? () => {} : onClose} title={`Reply: ${ticket.subject}`} footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" form="reply-form" loading={busy}>Send reply</Button></div>}>
      <form id="reply-form" onSubmit={submit} className="space-y-3">
        <div className="rounded-xl bg-slate-50 p-3 text-sm"><p className="whitespace-pre-wrap text-ink">{ticket.message}</p></div>
        <TextArea label="Your reply" value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} hint={ticket.contact.includes('@') ? `Emailed to ${ticket.contact} when email is configured${ticket.userId ? ', and shown in their Help page' : ''}.` : ticket.userId ? 'Shown in their Help page and notifications.' : 'This visitor gave a phone number. Reply by phone or SMS; the reply is stored here.'} />
        {error && <Alert tone="danger">{error}</Alert>}
      </form>
    </Modal>
  );
}

export default function AdminTicketsPage() {
  useDocumentTitle('Support · Admin');
  const { token } = useAuth();
  const toast = useToast();
  const list = useAdminList(admin.tickets, ['status']);
  const [replying, setReplying] = useState(null);
  const [closing, setClosing] = useState(null);
  const [busy, setBusy] = useState(false);

  async function close() {
    setBusy(true);
    try {
      await admin.closeTicket(token, closing.id);
      toast.success('Request closed.');
      list.reload({ quiet: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
      setClosing(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader className="px-0" title="Support requests" description="Messages sent from the contact form and Help & support." />
      <FilterBar list={list} placeholder="Subject, message, name or contact" selects={[{ key: 'status', label: 'Status', options: [['open', 'Open'], ['answered', 'Answered'], ['closed', 'Closed']] }]} />
      <ListBody list={list} empty="No support requests">
        {(items) => (
          <ul className="space-y-3">
            {items.map((t) => (
              <Card as="li" key={t.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink">{t.subject}</span>
                  <StatusBadge value={t.status} />
                  <span className="ml-auto text-xs text-muted">{shortDate(t.createdAt)}</span>
                </div>
                <p className="text-xs text-muted">
                  {topic(t.category)} · {t.name} · {t.contact}
                  {t.userId ? <> · <Link to={`/admin/users/${t.userId}`} className="text-primary hover:underline">@{t.username}</Link></> : ' · visitor'}
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink">{t.message}</p>
                {t.reply && (
                  <div className="mt-3 rounded-xl bg-primary-soft p-3 text-sm">
                    <p className="text-xs font-semibold text-primary">Reply · {shortDate(t.repliedAt)}</p>
                    <p className="mt-1 whitespace-pre-wrap text-ink">{t.reply}</p>
                  </div>
                )}
                {t.status !== 'closed' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => setReplying(t)}><Reply className="h-4 w-4" aria-hidden="true" /> {t.reply ? 'Reply again' : 'Reply'}</Button>
                    <Button size="sm" variant="outline" onClick={() => setClosing(t)}><XCircle className="h-4 w-4" aria-hidden="true" /> Close</Button>
                  </div>
                )}
              </Card>
            ))}
          </ul>
        )}
      </ListBody>
      {replying && <ReplyDialog ticket={replying} onClose={() => setReplying(null)} onDone={(msg) => { setReplying(null); toast.success(msg); list.reload({ quiet: true }); }} />}
      <ConfirmDialog open={Boolean(closing)} title="Close this request?" message="Closed requests can no longer be answered." confirmLabel="Close request" loading={busy} onCancel={() => setClosing(null)} onConfirm={close} />
    </div>
  );
}
