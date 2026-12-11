import { useState } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { TextArea, TextField } from '../forms/TextField';
import { Select } from '../forms/Select';
import { useAuth } from '../../context/AuthContext';
import { community } from '../../services/communityService';

export const GROUP_CATEGORIES = ['Social media', 'Challenges', 'Online work', 'Learning', 'Business', 'Technology', 'Creative', 'Friendship', 'Other'];

/** Create a group, or edit one you manage (`group` given). `onSaved(group)`. */
export function GroupFormModal({ open, onClose, group, onSaved }) {
  const { token } = useAuth();
  const [values, setValues] = useState({
    name: group?.name ?? '',
    description: group?.description ?? '',
    category: group?.category ?? GROUP_CATEGORIES[0],
    privacy: group?.privacy ?? 'public',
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
    const data = { ...values, name: values.name.trim(), description: values.description.trim() };
    try {
      const res = group ? await community.updateGroup(token, group.id, data) : await community.createGroup(token, data);
      onSaved(res.group);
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
      title={group ? 'Edit group' : 'Create a group'}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="group-form" loading={saving}>{group ? 'Save changes' : 'Create group'}</Button>
        </div>
      }
    >
      <form id="group-form" onSubmit={submit} className="space-y-4" noValidate>
        <TextField label="Group name" value={values.name} onChange={set('name')} error={errors.name} maxLength={80} required />
        <TextArea label="Description" value={values.description} onChange={set('description')} error={errors.description} maxLength={1000} placeholder="What is this group about?" />
        <Select label="Category" value={values.category} onChange={set('category')} options={GROUP_CATEGORIES} error={errors.category} />
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Privacy</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {[['public', 'Public', 'Any member can join and read posts.'], ['private', 'Private', 'Members must be approved. Only members see posts.']].map(([value, label, hint]) => (
              <label key={value} className="flex cursor-pointer gap-3 rounded-xl border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                <input type="radio" name="privacy" value={value} checked={values.privacy === value} onChange={set('privacy')} className="mt-1 accent-[#0f3d2e]" />
                <span><span className="block text-sm font-semibold text-ink">{label}</span><span className="text-xs text-muted">{hint}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        {error && <Alert tone="danger">{error}</Alert>}
      </form>
    </Modal>
  );
}
