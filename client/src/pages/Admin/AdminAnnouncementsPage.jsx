import { useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Alert } from '../../components/common/Alert';
import { Badge } from '../../components/common/Badge';
import { PageHeader } from '../../components/common/PageHeader';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ListBody, shortDate, useAdminList } from '../../components/admin/AdminKit';
import { Checkbox } from '../../components/forms/Checkbox';
import { TextArea, TextField } from '../../components/forms/TextField';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { admin } from '../../services/communityService';

function AnnouncementForm({ item, onClose, onSaved }) {
  const { token } = useAuth();
  const [values, setValues] = useState({ title: item?.title ?? '', body: item?.body ?? '', published: item?.published ?? true });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError('');
    const data = { title: values.title.trim(), body: values.body.trim(), published: values.published };
    try {
      if (item) await admin.updateAnnouncement(token, item.id, data);
      else await admin.createAnnouncement(token, data);
      onSaved(item ? 'Announcement updated.' : values.published ? 'Announcement published.' : 'Draft saved.');
    } catch (err) {
      setErrors(err.details ?? {});
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={busy ? () => {} : onClose} title={item ? 'Edit announcement' : 'New announcement'}
      footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" form="announcement-form" loading={busy}>Save</Button></div>}>
      <form id="announcement-form" onSubmit={submit} className="space-y-4" noValidate>
        <TextField label="Title" value={values.title} onChange={(e) => setValues((v) => ({ ...v, title: e.target.value }))} error={errors.title} maxLength={120} />
        <TextArea label="Text" value={values.body} onChange={(e) => setValues((v) => ({ ...v, body: e.target.value }))} error={errors.body} maxLength={2000} />
        <Checkbox checked={values.published} onChange={(e) => setValues((v) => ({ ...v, published: e.target.checked }))} label="Published (shown to members on the home feed)" />
        {error && <Alert tone="danger">{error}</Alert>}
      </form>
    </Modal>
  );
}

/** Announcements shown in the members' home feed (administrators only). */
export default function AdminAnnouncementsPage() {
  useDocumentTitle('Announcements · Admin');
  const { token } = useAuth();
  const toast = useToast();
  const list = useAdminList((t, p) => admin.announcements(t, p.page));
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const saved = (msg) => { setEditing(null); toast.success(msg); list.reload({ quiet: true }); };
  async function run(fn, msg) {
    setBusy(true);
    try {
      await fn();
      saved(msg);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader className="px-0" title="Announcements" description="The latest published announcements appear in every member's home feed." actions={<Button onClick={() => setEditing({})}><Plus className="h-4 w-4" aria-hidden="true" /> New announcement</Button>} />
      <ListBody list={list} empty="No announcements yet">
        {(items) => (
          <ul className="space-y-3">
            {items.map((a) => (
              <Card as="li" key={a.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink">{a.title}</span>
                  <Badge tone={a.published ? 'success' : 'neutral'}>{a.published ? 'Published' : 'Draft'}</Badge>
                  <span className="ml-auto text-xs text-muted">{shortDate(a.createdAt)}{a.author && ` · ${a.author.fullName}`}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{a.body}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEditing(a)}><Pencil className="h-4 w-4" aria-hidden="true" /> Edit</Button>
                  <Button size="sm" variant="outline" onClick={() => run(() => admin.updateAnnouncement(token, a.id, { published: !a.published }), a.published ? 'Unpublished.' : 'Published.')}>
                    {a.published ? <><EyeOff className="h-4 w-4" aria-hidden="true" /> Unpublish</> : <><Eye className="h-4 w-4" aria-hidden="true" /> Publish</>}
                  </Button>
                  <Button size="sm" variant="ghost" className="text-danger" onClick={() => setDeleting(a)}><Trash2 className="h-4 w-4" aria-hidden="true" /> Delete</Button>
                </div>
              </Card>
            ))}
          </ul>
        )}
      </ListBody>
      {editing && <AnnouncementForm item={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={saved} />}
      <ConfirmDialog open={Boolean(deleting)} title="Delete this announcement?" message="It disappears from the home feed." loading={busy} onCancel={() => setDeleting(null)} onConfirm={() => run(() => admin.deleteAnnouncement(token, deleting.id), 'Announcement deleted.')} />
    </div>
  );
}
