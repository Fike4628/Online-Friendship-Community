import { useEffect, useRef, useState } from 'react';
import { BadgeCheck, Clock, Mail, RotateCcw, Smartphone } from 'lucide-react';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { OtpInput } from '../forms/OtpInput';
import { Field, TextField, inputClasses } from '../forms/TextField';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { verificationService } from '../../services/verificationService';
import { cn } from '../../utils/cn';

const COPY = {
  phone: {
    title: 'Phone number',
    Icon: Smartphone,
    noun: 'number',
    send: 'Send SMS code',
    sentTo: 'We sent a 6-digit code by SMS to',
    change: 'Change number',
    different: 'Use a different number',
  },
  email: {
    title: 'Email address',
    Icon: Mail,
    noun: 'email',
    send: 'Send email code',
    sentTo: 'We emailed a 6-digit code to',
    change: 'Change email',
    different: 'Use a different email',
  },
};

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const secondsUntil = (iso, now) => Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 1000));
export const formatPhone = (p) => (p?.startsWith('+251') ? `+251 ${p.slice(4, 7)} ${p.slice(7, 10)} ${p.slice(10)}` : p);
const show = (type, value) => (type === 'phone' ? formatPhone(value) : value);
// Phone numbers never wrap mid-number; long email addresses may.
const wrap = (type) => (type === 'phone' ? 'whitespace-nowrap' : 'break-all');

/** Current time, ticking every second while `active`. */
function useNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/**
 * One verification method (phone or email).
 * States: not verified → code sent / waiting → verifying → verified,
 * plus failed (wrong code), expired, locked (no attempts left) and resend countdown.
 */
export function VerificationCard({ type, data, maxAttempts = 5, onChange, onVerified, onRefresh }) {
  const { token } = useAuth();
  const toast = useToast();
  const copy = COPY[type];
  const [entry, setEntry] = useState(false); // typing a (new) number or address
  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(null); // 'sending' | 'verifying' | null
  const [error, setError] = useState('');
  const submitted = useRef('');

  const pending = data.pending;
  const now = useNow(Boolean(pending));
  const expiresIn = pending ? secondsUntil(pending.expiresAt, now) : 0;
  const resendIn = pending ? secondsUntil(pending.resendAvailableAt, now) : 0;
  const expired = Boolean(pending) && (pending.expired || expiresIn === 0);
  const locked = Boolean(pending) && !expired && pending.attemptsLeft === 0;

  const mode = entry || (!pending && !data.verified) ? 'entry' : pending ? 'code' : 'verified';

  const status = mode === 'verified'
    ? { tone: 'success', label: 'Verified' }
    : mode === 'code' && expired ? { tone: 'danger', label: 'Code expired' }
    : mode === 'code' && locked ? { tone: 'danger', label: 'Verification failed' }
    : mode === 'code' ? { tone: 'secondary', label: busy === 'verifying' ? 'Verifying…' : 'Waiting for code' }
    : { tone: 'neutral', label: data.verified ? 'Verified' : 'Not verified' };

  async function send(e) {
    e?.preventDefault();
    setFieldError('');
    setError('');
    if (!value.trim()) return setFieldError(type === 'phone' ? 'Enter your phone number.' : 'Enter your email address.');
    setBusy('sending');
    try {
      const res = await verificationService.send(token, type, value.trim());
      onChange(res.verification);
      setEntry(false);
      setCode('');
      submitted.current = '';
      toast.success(type === 'phone' ? 'Verification code sent by SMS.' : 'Verification code sent by email.');
    } catch (err) {
      if (err.details?.[type]) setFieldError(err.details[type]);
      else setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  async function resend() {
    setError('');
    setBusy('sending');
    try {
      const res = await verificationService.resend(token, type);
      onChange(res.verification);
      setCode('');
      submitted.current = '';
      toast.success('A new code is on its way.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  async function verify(candidate = code) {
    if (candidate.length < 6 || busy || expired || locked) return;
    submitted.current = candidate;
    setBusy('verifying');
    setError('');
    try {
      const res = await verificationService.verify(token, type, candidate);
      onChange(res.verification);
      onVerified(res.user);
      setCode('');
      toast.success(`${copy.title} verified.`);
    } catch (err) {
      setError(err.message);
      // Attempts left / expiry changed on the server.
      if (['CODE_INCORRECT', 'CODE_EXPIRED', 'TOO_MANY_ATTEMPTS'].includes(err.code)) onRefresh();
    } finally {
      setBusy(null);
    }
  }

  // Submit automatically once all six digits are in (not again for the same digits).
  useEffect(() => {
    if (code.length === 6 && code !== submitted.current) verify(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const startEntry = () => {
    setEntry(true);
    setValue('');
    setFieldError('');
    setError('');
  };

  return (
    <Card as="section" aria-labelledby={`${type}-title`} className="flex flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={cn('flex h-11 w-11 items-center justify-center rounded-xl', mode === 'verified' ? 'bg-success-soft text-success' : 'bg-primary-soft text-primary')}>
            <copy.Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 id={`${type}-title`} className="text-lg font-bold text-ink">{copy.title}</h2>
        </div>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>

      <div className="mt-5 flex-1" aria-live="polite">
        {mode === 'verified' && (
          <div>
            <p className={cn('flex items-center gap-2 text-lg font-semibold text-ink', wrap(type))}>
              <BadgeCheck className="h-5 w-5 shrink-0 text-success" aria-hidden="true" /> {show(type, data.value)}
            </p>
            {data.verifiedAt && <p className="mt-1 text-sm text-muted">Verified on {new Date(data.verifiedAt).toLocaleDateString()}</p>}
            <Button variant="outline" size="sm" className="mt-5" onClick={startEntry}>{copy.change}</Button>
          </div>
        )}

        {mode === 'entry' && (
          <form onSubmit={send} noValidate className="space-y-4">
            {!data.verified && data.value && (
              <p className="text-sm text-muted">Current {copy.noun}: <span className="font-medium text-ink">{show(type, data.value)}</span> (not verified)</p>
            )}
            {type === 'phone' ? (
              <Field label="Phone number" error={fieldError} hint="Ethio Telecom (09…) or Safaricom (07…) mobile number.">
                {(a11y) => (
                  <div className="flex gap-2">
                    <select aria-label="Country code" className={cn(inputClasses(false), 'h-11 w-28 shrink-0 pr-2')} defaultValue="+251">
                      <option value="+251">🇪🇹 +251</option>
                    </select>
                    <input
                      {...a11y}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      placeholder="911 234 567"
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      className={cn(inputClasses(fieldError), 'h-11')}
                    />
                  </div>
                )}
              </Field>
            ) : (
              <TextField
                label="Email address"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                error={fieldError}
              />
            )}
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={busy === 'sending'}>{copy.send}</Button>
              {(data.verified || pending) && (
                <Button type="button" variant="ghost" onClick={() => setEntry(false)}>Cancel</Button>
              )}
            </div>
          </form>
        )}

        {mode === 'code' && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              {copy.sentTo} <span className={cn('font-semibold text-ink', wrap(type))}>{show(type, pending.destination)}</span>.
            </p>
            {expired && <Alert tone="warning" title="Code expired">Request a new code to continue.</Alert>}
            {locked && <Alert tone="danger" title="Verification failed">Too many incorrect attempts. Request a new code.</Alert>}
            {!expired && !locked && error && <Alert tone="danger">{error}</Alert>}
            {(expired || locked) && error && !/expired|attempts/i.test(error) && <Alert tone="danger">{error}</Alert>}

            <OtpInput
              label={`${copy.title} code`}
              value={code}
              onChange={(v) => {
                setCode(v);
                if (error) setError('');
              }}
              error={Boolean(error) && !expired && !locked}
              disabled={expired || locked || busy === 'verifying'}
            />

            {!expired && !locked && (
              <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Code expires in {mmss(expiresIn)}
                {pending.attemptsLeft < maxAttempts && ` · ${pending.attemptsLeft} ${pending.attemptsLeft === 1 ? 'attempt' : 'attempts'} left`}
              </p>
            )}

            <Button className="w-full" loading={busy === 'verifying'} disabled={code.length < 6 || expired || locked} onClick={() => verify()}>
              Verify
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <Button variant="ghost" size="sm" onClick={resend} disabled={resendIn > 0 || busy !== null} loading={busy === 'sending'}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {resendIn > 0 ? `Resend code in ${mmss(resendIn)}` : 'Resend code'}
              </Button>
              <button type="button" onClick={startEntry} className="font-medium text-primary hover:underline">{copy.different}</button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
