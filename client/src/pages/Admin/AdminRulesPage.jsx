import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Alert } from '../../components/common/Alert';
import { PageHeader } from '../../components/common/PageHeader';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { TextArea, TextField } from '../../components/forms/TextField';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { admin, support } from '../../services/communityService';

function RuleForm({ rule, section, onClose, onSaved }) {
  const { token } = useAuth();
  const [values, setValues] = useState({ title: rule?.title ?? '', body: rule?.body ?? '', position: rule?.position ?? '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError('');
    const data = { title: values.title.trim(), body: values.body.trim(), ...(values.position !== '' ? { position: Number(values.position) } : {}) };
    try {
      if (rule) await admin.updateRule(token, rule.id, data);
      else await admin.createRule(token, { ...data, section });
      onSaved(rule ? 'Rule updated.' : 'Rule added.');
    } catch (err) {
      setErrors(err.details ?? {});
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={busy ? () => {} : onClose} title={rule ? 'Edit' : section === 'condition' ? 'Add a membership condition' : 'Add a rule'}
      footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" form="rule-form" loading={busy}>Save</Button></div>}>
      <form id="rule-form" onSubmit={submit} className="space-y-4" noValidate>
        <TextField label="Title" value={values.title} onChange={(e) => setValues((v) => ({ ...v, title: e.target.value }))} error={errors.title} maxLength={80} />
        <TextArea label="Text" value={values.body} onChange={(e) => setValues((v) => ({ ...v, body: e.target.value }))} error={errors.body} maxLength={500} />
        <TextField label="Position (optional)" type="number" min={0} max={1000} value={values.position} onChange={(e) => setValues((v) => ({ ...v, position: e.target.value }))} error={errors.position} hint="Lower numbers come first. Empty puts it at the end." />
        {error && <Alert tone="danger">{error}</Alert>}
      </form>
    </Modal>
  );
}

/** Membership conditions and community rules shown on the public Rules page (administrators only). */
export default function AdminRulesPage() {
  useDocumentTitle('Rules · Admin');
  const { token } = useAuth();
  const toast = useToast();
  const { status, data, error, reload } = useResource(() => support.rules(), []);
  const [editing, setEditing] = useState(null); // { rule?, section }
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const saved = (msg) => { setEditing(null); toast.success(msg); reload({ quiet: true }); };
  async function remove() {
    setBusy(true);
    try {
      await admin.deleteRule(token, deleting.id);
      saved('Deleted.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  }

  const section = (key, title, items) => (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-ink">{title}</h2>
        <Button size="sm" onClick={() => setEditing({ section: key })}><Plus className="h-4 w-4" aria-hidden="true" /> Add</Button>
      </div>
      {items.length === 0 ? <p className="mt-3 text-sm text-muted">Nothing here yet.</p> : (
        <ol className="mt-3 divide-y divide-border">
          {items.map((r, i) => (
            <li key={r.id} className="flex gap-3 py-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft font-display font-bold text-primary">{i + 1}</span>
              <span className="min-w-0 flex-1"><span className="block font-semibold text-ink">{r.title}</span><span className="text-sm text-muted">{r.body}</span></span>
              <span className="flex shrink-0 gap-1">
                <Button size="icon" variant="ghost" onClick={() => setEditing({ rule: r, section: key })} aria-label={`Edit ${r.title}`}><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" className="text-danger" onClick={() => setDeleting(r)} aria-label={`Delete ${r.title}`}><Trash2 className="h-4 w-4" /></Button>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );

  return (
    <div className="space-y-4">
      <PageHeader className="px-0" title="Community rules" description="Changes appear on the public Rules page and the home page right away." />
      {status === 'loading' && <ListSkeleton rows={3} />}
      {status === 'error' && <ErrorState className="px-0" message={error} onRetry={reload} />}
      {data && (
        <>
          {section('condition', 'Membership conditions', data.conditions)}
          {section('rule', 'Community rules', data.rules)}
        </>
      )}
      {editing && <RuleForm rule={editing.rule} section={editing.section} onClose={() => setEditing(null)} onSaved={saved} />}
      <ConfirmDialog open={Boolean(deleting)} title={`Delete “${deleting?.title}”?`} message="It disappears from the public Rules page. The audit log keeps a copy." loading={busy} onCancel={() => setDeleting(null)} onConfirm={remove} />
    </div>
  );
}
