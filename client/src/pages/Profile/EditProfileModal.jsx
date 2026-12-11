import { useState } from 'react';
import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/common/Button';
import { Alert } from '../../components/common/Alert';
import { TextArea, TextField } from '../../components/forms/TextField';
import { useAuth } from '../../context/AuthContext';
import { community } from '../../services/communityService';
import { INTERESTS } from '../../utils/interests';
import { cn } from '../../utils/cn';
import { ProfilePhotoPicker } from '../../components/profile/ProfilePhotoPicker';

/** Edit your own photo, name, bio, location, occupation and interests. */
export function EditProfileModal({ open, onClose, member, onSaved }) {
  const { token, setUser } = useAuth();
  const [values, setValues] = useState(() => ({
    fullName: member.fullName,
    bio: member.bio ?? '',
    location: member.location ?? '',
    occupation: member.occupation ?? '',
    interests: member.interests ?? [],
  }));
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));
  const toggle = (i) => setValues((v) => ({ ...v, interests: v.interests.includes(i) ? v.interests.filter((x) => x !== i) : [...v.interests, i] }));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setError('');
    try {
      const { user } = await community.updateProfile(token, {
        fullName: values.fullName.trim(),
        bio: values.bio.trim(),
        location: values.location.trim(),
        occupation: values.occupation.trim(),
        interests: values.interests,
      });
      setUser(user);
      onSaved();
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
      title="Edit profile"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="profile-form" loading={saving}>Save changes</Button>
        </div>
      }
    >
      <section aria-label="Profile photo" className="mb-5 border-b border-border pb-5">
        <ProfilePhotoPicker onChange={onSaved} />
      </section>
      <form id="profile-form" onSubmit={submit} className="space-y-4" noValidate>
        <TextField label="Full name" value={values.fullName} onChange={set('fullName')} error={errors.fullName} maxLength={100} required />
        <TextArea label="Bio" value={values.bio} onChange={set('bio')} error={errors.bio} maxLength={160} hint={`${values.bio.length}/160`} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Location" value={values.location} onChange={set('location')} error={errors.location} maxLength={100} placeholder="e.g. Addis Ababa" />
          <TextField label="Occupation" value={values.occupation} onChange={set('occupation')} error={errors.occupation} maxLength={100} placeholder="e.g. Student" />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Interests</legend>
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((i) => {
              const on = values.interests.includes(i);
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(i)}
                  className={cn('min-h-9 rounded-full px-3.5 text-sm font-medium ring-1 transition-colors', on ? 'bg-primary text-white ring-primary' : 'bg-white text-ink ring-border hover:ring-primary/40')}
                >
                  {i}
                </button>
              );
            })}
          </div>
        </fieldset>
        <p className="text-xs text-muted">Who can see your profile is set in Settings → Privacy.</p>
        {error && <Alert tone="danger">{error}</Alert>}
      </form>
    </Modal>
  );
}
