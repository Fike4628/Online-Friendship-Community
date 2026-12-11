import { useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { TextArea, TextField } from '../forms/TextField';
import { Select } from '../forms/Select';
import { useAuth } from '../../context/AuthContext';
import { support } from '../../services/communityService';

export const TICKET_CATEGORIES = [
  { value: 'account', label: 'My account' },
  { value: 'payment', label: 'Membership payment' },
  { value: 'technical', label: 'Something is not working' },
  { value: 'report', label: 'Report a problem with a member' },
  { value: 'feedback', label: 'Feedback or idea' },
  { value: 'other', label: 'Something else' },
];

/** Contact the support team. Works for visitors and signed-in members (who also see replies in Help). */
export function SupportForm({ onSent }) {
  const { token, user } = useAuth();
  const blank = { name: user?.fullName ?? '', contact: user?.email ?? user?.phone ?? '', category: 'account', subject: '', message: '' };
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setSending(true);
    setErrors({});
    setError('');
    setSent(false);
    try {
      const res = await support.createTicket(token, values);
      setSent(true);
      setValues({ ...blank, category: values.category });
      onSent?.(res.ticket);
    } catch (err) {
      setErrors(err.details ?? {});
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {sent && (
        <Alert tone="success" title="Message sent">
          Thank you. We'll reply to the email address or phone number you gave{user ? ', and you can read the reply under "My requests"' : ''}.
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Your name" value={values.name} onChange={set('name')} error={errors.name} autoComplete="name" required maxLength={100} />
        <TextField label="Email or phone" value={values.contact} onChange={set('contact')} error={errors.contact} autoComplete="email" required maxLength={254} hint="So we can reply to you." />
      </div>
      <Select label="Topic" value={values.category} onChange={set('category')} options={TICKET_CATEGORIES} error={errors.category} />
      <TextField label="Subject" value={values.subject} onChange={set('subject')} error={errors.subject} required maxLength={120} />
      <TextArea label="Message" value={values.message} onChange={set('message')} error={errors.message} required maxLength={4000} hint="Please don't include passwords or verification codes." />
      {error && <Alert tone="danger">{error}</Alert>}
      <Button type="submit" loading={sending}>
        <Send className="h-4 w-4" aria-hidden="true" /> Send message
      </Button>
    </form>
  );
}
