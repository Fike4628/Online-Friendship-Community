import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Check, Copy, Info, Send, ShieldCheck, Smartphone } from 'lucide-react';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { Checkbox } from '../forms/Checkbox';
import { TextField } from '../forms/TextField';
import { formatMoney } from '../../utils/format';
import { cn } from '../../utils/cn';

const ICONS = { cbe: Building2, telebirr: Smartphone };
const ID_HINT = {
  cbe: 'The transaction reference on your CBE receipt or SMS (for example FT24123ABCDE).',
  telebirr: 'The transaction number in your telebirr SMS (for example CHK1ABCDEF).',
};

function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the number is still visible to copy by hand */
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-muted hover:bg-primary-soft hover:text-primary"
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
    >
      {copied ? <Check className="h-4 w-4 text-success" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

/**
 * Bank / telebirr transfer: the member pays to one of the accounts from the server's plan, then
 * submits the transaction ID. The membership is activated only after an administrator approves it.
 */
export function ManualPaymentForm({ plan, defaultName, onSubmit }) {
  const [method, setMethod] = useState(plan.accounts[0]?.method);
  const [form, setForm] = useState({ transactionId: '', payerName: defaultName || '', payerAccount: '' });
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const amount = formatMoney(plan.amount, plan.currency);
  const account = plan.accounts.find((a) => a.method === method);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    const next = {};
    if (!/^[A-Za-z0-9-]{6,40}$/.test(form.transactionId.trim())) next.transactionId = 'Enter the transaction ID exactly as it appears on your receipt (6–40 letters or numbers).';
    if (form.payerName.trim().length < 2) next.payerName = 'Enter the name the money was sent from.';
    setErrors(next);
    if (Object.keys(next).length) return;
    if (!agreed) return setError('Please confirm the transfer and accept the payment terms to continue.');
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({ method, transactionId: form.transactionId.trim(), payerName: form.payerName.trim(), payerAccount: form.payerAccount.trim() });
    } catch (err) {
      setErrors(err.details || {});
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-6" noValidate>
      <fieldset>
        <legend className="text-sm font-semibold text-ink">1. Choose how you will pay</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {plan.accounts.map((a) => {
            const Icon = ICONS[a.method] ?? Building2;
            return (
              <label
                key={a.method}
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-xl border bg-white p-4 transition-colors',
                  method === a.method ? 'border-primary ring-4 ring-primary/10' : 'border-border hover:border-primary/40',
                )}
              >
                <input type="radio" name="method" value={a.method} checked={method === a.method} onChange={() => setMethod(a.method)} className="h-4 w-4 accent-primary" />
                <span className={cn('rounded-lg p-2', method === a.method ? 'bg-primary-soft text-primary' : 'bg-slate-100 text-muted')}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-ink">{a.label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {account && (
        <section aria-labelledby="pay-to" className="rounded-xl border border-primary/30 bg-primary-soft/40 p-5">
          <h2 id="pay-to" className="text-sm font-semibold text-ink">2. Send exactly {amount} to</h2>
          <dl className="mt-3 divide-y divide-border rounded-lg border border-border bg-white text-sm">
            <div className="flex items-center justify-between gap-3 px-4 py-2">
              <dt className="text-muted">{account.method === 'telebirr' ? 'telebirr number' : 'Account number'}</dt>
              <dd className="flex items-center gap-1 font-mono text-base font-semibold text-ink">
                <span data-testid="pay-to-number">{account.number}</span>
                <CopyButton value={account.number} label={account.method === 'telebirr' ? 'telebirr number' : 'account number'} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="text-muted">Account name</dt>
              <dd className="text-right font-semibold text-ink">{plan.accountName}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="text-muted">Amount</dt>
              <dd className="font-semibold text-ink">{amount}</dd>
            </div>
          </dl>
          <p className="mt-3 flex gap-2 text-xs text-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>Check that the account name shows <strong className="font-semibold text-ink">{plan.accountName}</strong> before you confirm the transfer.</span>
          </p>
        </section>
      )}

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-ink">3. Tell us about your transfer</legend>
        <TextField label="Transaction ID" value={form.transactionId} onChange={set('transactionId')} error={errors.transactionId} hint={ID_HINT[method]} autoComplete="off" spellCheck={false} required />
        <TextField label="Sender name" value={form.payerName} onChange={set('payerName')} error={errors.payerName} hint="The name on the account or telebirr wallet the money came from." autoComplete="name" required />
        <TextField
          label={method === 'telebirr' ? 'Sender phone number (optional)' : 'Sender account number (optional)'}
          value={form.payerAccount}
          onChange={set('payerAccount')}
          error={errors.payerAccount}
          inputMode="numeric"
          autoComplete="off"
        />
      </fieldset>

      <div className="rounded-xl bg-slate-50 p-4 text-sm text-muted">
        <p className="flex items-center gap-2 font-semibold text-ink"><Info className="h-4 w-4 text-primary" aria-hidden="true" />What happens next</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>An administrator checks your transfer against the {account?.label ?? 'bank'} record.</li>
          <li>Once it is approved, your membership is activated and you can enter the community.</li>
          <li>If something does not match, you will see the reason here and can submit again.</li>
        </ol>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}

      <Checkbox
        checked={agreed}
        onChange={(e) => setAgreed(e.target.checked)}
        label={<>I have sent {amount} as a one-time payment and agree to the <Link to="/terms" className="font-medium text-primary hover:underline">payment terms</Link> and <Link to="/refund-policy" className="font-medium text-primary hover:underline">refund policy</Link>.</>}
      />
      <Button type="submit" size="lg" className="w-full" loading={submitting}>
        <Send className="h-4 w-4" aria-hidden="true" /> Submit for approval
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" /> Never share your PIN or password. We only need the transaction ID.
      </p>
    </form>
  );
}
