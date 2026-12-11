import { useState } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { TextArea, TextField } from '../forms/TextField';
import { useAuth } from '../../context/AuthContext';
import { community } from '../../services/communityService';

/** <input type="datetime-local"> value in the member's own time zone. */
const toLocalInput = (value) => {
  if (!value) return '';
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocalInput = (value) => (value ? new Date(value).toISOString() : undefined);

/** Create an event, or edit your own (`event` given). `onSaved(event)`. */
export function EventFormModal({ open, onClose, event, onSaved }) {
  const { token } = useAuth();
  const [values, setValues] = useState({
    title: event?.title ?? '',
    description: event?.description ?? '',
    startsAt: toLocalInput(event?.startsAt),
    endsAt: toLocalInput(event?.endsAt),
    location: event?.location ?? '',
    onlineUrl: event?.onlineUrl ?? '',
    capacity: event?.capacity ?? '',
  });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setError('');
    const data = {
      title: values.title.trim(),
      description: values.description.trim(),
      startsAt: fromLocalInput(values.startsAt),
      endsAt: fromLocalInput(values.endsAt) ?? (event ? null : undefined),
      // When editing, an empty field clears it on the server.
      location: values.location.trim() || (event ? '' : undefined),
      onlineUrl: values.onlineUrl.trim() || (event ? '' : undefined),
      capacity: values.capacity === '' ? (event ? null : undefined) : Number(values.capacity),
    };
    try {
      const res = event ? await community.updateEvent(token, event.id, data) : await community.createEvent(token, data);
      onSaved(res.event);
      onClose();
    } catch (err) {
      setErrors(err.details ?? {});
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={saving ? () => {} : onClose}
      title={event ? 'Edit event' : 'Create an event'}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="event-form" loading={saving}>{event ? 'Save changes' : 'Create event'}</Button>
        </div>
      }
    >
      <form id="event-form" onSubmit={submit} className="space-y-4" noValidate>
        <TextField label="Title" value={values.title} onChange={set('title')} error={errors.title} maxLength={120} required />
        <TextArea label="Description" value={values.description} onChange={set('description')} error={errors.description} maxLength={2000} placeholder="What will happen? Who is it for?" />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Starts" type="datetime-local" value={values.startsAt} onChange={set('startsAt')} error={errors.startsAt} required />
          <TextField label="Ends (optional)" type="datetime-local" value={values.endsAt} onChange={set('endsAt')} error={errors.endsAt} min={values.startsAt || undefined} />
        </div>
        <TextField label="Location" value={values.location} onChange={set('location')} error={errors.location} maxLength={200} placeholder="e.g. Bole, Addis Ababa" hint="Add a location, an online link, or both." />
        <TextField label="Online link" type="url" value={values.onlineUrl} onChange={set('onlineUrl')} error={errors.onlineUrl} maxLength={500} placeholder="https://" hint="Only people who join can see the link." />
        <TextField label="Places (optional)" type="number" min={1} max={10000} value={values.capacity} onChange={set('capacity')} error={errors.capacity} hint="Leave empty for no limit." />
        {error && <Alert tone="danger">{error}</Alert>}
      </form>
    </Modal>
  );
}
