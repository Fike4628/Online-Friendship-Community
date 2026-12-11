import { useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { Alert } from './Alert';
import { TextArea } from '../forms/TextField';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { community } from '../../services/communityService';

export const REPORT_REASONS = [
  ['spam', 'Spam or advertising'],
  ['fake_engagement', 'Fake likes, follows or engagement'],
  ['scam', 'Scam or fraud'],
  ['harassment', 'Harassment or bullying'],
  ['hate', 'Hate speech'],
  ['inappropriate', 'Inappropriate content'],
  ['fake_account', 'Fake account'],
  ['privacy', "Shares someone's private information"],
  ['other', 'Something else'],
];

/** Report a post, comment, member, group, event or message to the moderators. */
export function ReportDialog({ open, onClose, targetType, targetId, what = 'this' }) {
  const { token } = useAuth();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!reason) return setError('Choose a reason.');
    setSending(true);
    setError('');
    try {
      await community.report(token, { targetType, targetId, reason, details: details.trim() || undefined });
      toast.success('Thanks. Our moderators will review your report.');
      setReason('');
      setDetails('');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={sending ? () => {} : onClose}
      title={`Report ${what}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={sending}>Cancel</Button>
          <Button variant="danger" type="submit" form="report-form" loading={sending}>Send report</Button>
        </div>
      }
    >
      <form id="report-form" onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">Reports are private. The person you report won't know who reported them.</p>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Why are you reporting {what}?</legend>
          <div className="space-y-1.5">
            {REPORT_REASONS.map(([value, label]) => (
              <label key={value} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} className="accent-[#0f3d2e]" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <TextArea label="Details (optional)" value={details} maxLength={1000} onChange={(e) => setDetails(e.target.value)} placeholder="Anything that helps the moderators understand." />
        {error && <Alert tone="danger">{error}</Alert>}
      </form>
    </Modal>
  );
}
