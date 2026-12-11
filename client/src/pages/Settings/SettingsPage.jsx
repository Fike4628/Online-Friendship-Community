import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Alert } from '../../components/common/Alert';
import { Badge } from '../../components/common/Badge';
import { PageHeader } from '../../components/common/PageHeader';
import { Tabs } from '../../components/common/Tabs';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { TextField } from '../../components/forms/TextField';
import { PasswordField } from '../../components/forms/PasswordField';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { community } from '../../services/communityService';
import { cn } from '../../utils/cn';

const TABS = [
  { id: 'account', label: 'Account' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'security', label: 'Security' },
];

function Section({ title, description, children }) {
  return (
    <Card className="rounded-none border-x-0 p-4 sm:rounded-(--radius-card) sm:border-x sm:p-6">
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function Choice({ name, value, current, onChange, label, hint, disabled }) {
  return (
    <label className={cn('flex cursor-pointer gap-3 rounded-xl border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft', disabled && 'opacity-60')}>
      <input type="radio" name={name} value={value} checked={current === value} onChange={() => onChange(value)} disabled={disabled} className="mt-1 accent-[#0f3d2e]" />
      <span><span className="block text-sm font-semibold text-ink">{label}</span>{hint && <span className="text-xs text-muted">{hint}</span>}</span>
    </label>
  );
}

function Toggle({ label, hint, checked, onChange, disabled }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 py-2">
      <span><span className="block text-sm font-medium text-ink">{label}</span>{hint && <span className="text-xs text-muted">{hint}</span>}</span>
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} />
        <span className="h-6 w-11 rounded-full bg-slate-300 transition-colors peer-checked:bg-primary peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20" aria-hidden="true" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" aria-hidden="true" />
      </span>
    </label>
  );
}

function AccountTab({ settings, onSaved }) {
  const { token, setUser } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState({ fullName: settings.account.fullName, username: settings.account.username });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const a = settings.account;

  async function submit(e) {
    e.preventDefault();
    const changes = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]).filter(([k, v]) => v !== a[k]));
    if (!Object.keys(changes).length) return toast.success('Nothing to change.');
    setSaving(true);
    setErrors({});
    try {
      const { user } = await community.updateAccount(token, changes);
      setUser(user);
      onSaved();
      toast.success('Account updated.');
    } catch (err) {
      setErrors(err.details ?? {});
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Section title="Your account" description="Your name and @username are shown to other members.">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <TextField label="Full name" value={values.fullName} onChange={(e) => setValues((v) => ({ ...v, fullName: e.target.value }))} error={errors.fullName} maxLength={100} />
          <TextField label="Username" value={values.username} onChange={(e) => setValues((v) => ({ ...v, username: e.target.value.toLowerCase() }))} error={errors.username} maxLength={20} hint="3–20 letters, numbers or underscores." />
          <Button type="submit" loading={saving}>Save changes</Button>
        </form>
      </Section>
      <Section title="Phone and email" description="Used to sign in and to recover your account.">
        <ul className="space-y-2 text-sm">
          <li className="flex flex-wrap items-center gap-2"><span className="w-14 text-muted">Email</span><span className="font-medium text-ink">{a.email ?? 'Not added'}</span>{a.email && <Badge tone={a.emailVerified ? 'success' : 'warning'}>{a.emailVerified ? 'Verified' : 'Not verified'}</Badge>}</li>
          <li className="flex flex-wrap items-center gap-2"><span className="w-14 text-muted">Phone</span><span className="font-medium text-ink">{a.phone ?? 'Not added'}</span>{a.phone && <Badge tone={a.phoneVerified ? 'success' : 'warning'}>{a.phoneVerified ? 'Verified' : 'Not verified'}</Badge>}</li>
        </ul>
        <Button to="/app/verification" variant="outline" size="sm" className="mt-4"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> Manage verification</Button>
      </Section>
    </div>
  );
}

function PrivacyTab({ settings, onSaved }) {
  const { token } = useAuth();
  const toast = useToast();
  const [privacy, setPrivacy] = useState(settings.privacy);
  const [saving, setSaving] = useState('');

  async function change(key, value) {
    const previous = privacy;
    setPrivacy((p) => ({ ...p, [key]: value }));
    setSaving(key);
    try {
      await community.updatePrivacy(token, { [key]: value });
      onSaved();
      toast.success('Privacy updated.');
    } catch (err) {
      setPrivacy(previous);
      toast.error(err.message);
    } finally {
      setSaving('');
    }
  }

  return (
    <div className="space-y-4">
      <Section title="Who can see your profile" description="Your name and @username are always visible to members. This controls your bio, details, posts list and friends.">
        <div className="grid gap-2">
          <Choice name="profileVisibility" value="community" current={privacy.profileVisibility} onChange={(v) => change('profileVisibility', v)} disabled={Boolean(saving)} label="All members" hint="Anyone in the community." />
          <Choice name="profileVisibility" value="friends" current={privacy.profileVisibility} onChange={(v) => change('profileVisibility', v)} disabled={Boolean(saving)} label="Friends only" />
          <Choice name="profileVisibility" value="private" current={privacy.profileVisibility} onChange={(v) => change('profileVisibility', v)} disabled={Boolean(saving)} label="Only me" />
        </div>
      </Section>
      <Section title="Friend requests">
        <div className="grid gap-2 sm:grid-cols-2">
          <Choice name="friendRequestsFrom" value="everyone" current={privacy.friendRequestsFrom} onChange={(v) => change('friendRequestsFrom', v)} disabled={Boolean(saving)} label="Anyone can send me requests" />
          <Choice name="friendRequestsFrom" value="nobody" current={privacy.friendRequestsFrom} onChange={(v) => change('friendRequestsFrom', v)} disabled={Boolean(saving)} label="Nobody" hint="You can still send requests." />
        </div>
      </Section>
      <Section title="Private messages">
        <div className="grid gap-2 sm:grid-cols-2">
          <Choice name="messagesFrom" value="friends" current={privacy.messagesFrom} onChange={(v) => change('messagesFrom', v)} disabled={Boolean(saving)} label="My friends" />
          <Choice name="messagesFrom" value="nobody" current={privacy.messagesFrom} onChange={(v) => change('messagesFrom', v)} disabled={Boolean(saving)} label="Nobody" hint="Turns off new messages to you." />
        </div>
      </Section>
    </div>
  );
}

const NOTIFY = [
  ['friendRequests', 'Friend requests', 'New requests and accepted requests.'],
  ['reactions', 'Reactions', 'When someone reacts to your post.'],
  ['comments', 'Comments', 'When someone comments on your post.'],
  ['groups', 'Groups', 'Join requests and approvals.'],
  ['events', 'Events', 'People joining your events, and cancellations.'],
];

function NotificationsTab({ settings, onSaved }) {
  const { token } = useAuth();
  const toast = useToast();
  const [prefs, setPrefs] = useState(settings.notifications);

  async function change(key, value) {
    const previous = prefs;
    setPrefs((p) => ({ ...p, [key]: value }));
    try {
      await community.updateNotificationSettings(token, { [key]: value });
      onSaved();
    } catch (err) {
      setPrefs(previous);
      toast.error(err.message);
    }
  }

  return (
    <Section title="In-app notifications" description="Choose what you are notified about. Messages from moderators and support are always shown.">
      <div className="divide-y divide-border">
        {NOTIFY.map(([key, label, hint]) => <Toggle key={key} label={label} hint={hint} checked={prefs[key]} onChange={(v) => change(key, v)} />)}
      </div>
    </Section>
  );
}

function SecurityTab() {
  const { token, replaceToken, signOut } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (values.newPassword !== values.confirm) return setErrors({ confirm: 'The passwords do not match.' });
    setSaving(true);
    setErrors({});
    try {
      const res = await community.changePassword(token, { currentPassword: values.currentPassword, newPassword: values.newPassword });
      replaceToken(res.token);
      setValues({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Password changed. Other devices were signed out.');
    } catch (err) {
      setErrors(err.details ?? (err.code === 'WRONG_PASSWORD' ? { currentPassword: err.message } : err.code === 'SAME_PASSWORD' ? { newPassword: err.message } : {}));
      if (!err.details && !['WRONG_PASSWORD', 'SAME_PASSWORD'].includes(err.code)) toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function everywhere() {
    setSigningOut(true);
    try {
      await community.signOutEverywhere(token);
      signOut();
    } catch (err) {
      toast.error(err.message);
      setSigningOut(false);
      setConfirmOut(false);
    }
  }

  return (
    <div className="space-y-4">
      <Section title="Change password" description="Changing your password signs you out on all other devices.">
        <form onSubmit={submit} className="max-w-md space-y-4" noValidate>
          <PasswordField label="Current password" value={values.currentPassword} onChange={set('currentPassword')} error={errors.currentPassword} autoComplete="current-password" />
          <PasswordField label="New password" value={values.newPassword} onChange={set('newPassword')} error={errors.newPassword} autoComplete="new-password" hint="At least 8 characters, with a letter and a number." />
          <PasswordField label="Confirm new password" value={values.confirm} onChange={set('confirm')} error={errors.confirm} autoComplete="new-password" />
          <Button type="submit" loading={saving} disabled={!values.currentPassword || !values.newPassword}><KeyRound className="h-4 w-4" aria-hidden="true" /> Change password</Button>
        </form>
      </Section>
      <Section title="Sessions" description="Lost a phone or used a shared computer? Sign out everywhere, including this device.">
        <Button variant="outline" onClick={() => setConfirmOut(true)}><LogOut className="h-4 w-4" aria-hidden="true" /> Sign out of all devices</Button>
      </Section>
      <ConfirmDialog open={confirmOut} title="Sign out everywhere?" message="You'll need to sign in again on every device, including this one." confirmLabel="Sign out everywhere" loading={signingOut} onCancel={() => setConfirmOut(false)} onConfirm={everywhere} />
    </div>
  );
}

/** Account, privacy, notification and security settings. */
export default function SettingsPage() {
  useDocumentTitle('Settings');
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'account';
  const { status, data, error, reload } = useResource(() => community.settings(token), [token]);
  const saved = () => reload({ quiet: true });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Settings" />
      <Tabs className="px-4 sm:px-0" label="Settings sections" value={tab} onChange={(t) => setParams(t === 'account' ? {} : { tab: t }, { replace: true })} tabs={TABS} />
      {status === 'loading' && !data && <ListSkeleton rows={2} className="px-4 sm:px-0" />}
      {status === 'error' && <ErrorState message={error} onRetry={reload} />}
      {data && (
        <>
          {tab === 'account' && <AccountTab settings={data} onSaved={saved} />}
          {tab === 'privacy' && <PrivacyTab settings={data} onSaved={saved} />}
          {tab === 'notifications' && <NotificationsTab settings={data} onSaved={saved} />}
          {tab === 'security' && <SecurityTab />}
        </>
      )}
      <Alert tone="info" className="mx-4 sm:mx-0">Need help with your account? Visit <a href="/app/help" className="font-semibold underline">Help &amp; support</a>.</Alert>
    </div>
  );
}
