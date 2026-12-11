import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, CreditCard, Info, Loader2, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Alert } from '../../components/common/Alert';
import { Badge } from '../../components/common/Badge';
import { Stepper } from '../../components/common/Stepper';
import { Checkbox } from '../../components/forms/Checkbox';
import { useAuth } from '../../context/AuthContext';
import { authService, isMockApi } from '../../services/authService';
import { formatMoney, MEMBERSHIP_FEE } from '../../utils/format';
import { cn } from '../../utils/cn';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ManualPaymentForm } from '../../components/payments/ManualPaymentForm';

// The payment provider is still to be chosen (spec 3.7); these are the method categories it must offer.
const methods = [
  { id: 'mobile_money', label: 'Mobile money', detail: 'Pay from your mobile wallet', Icon: Smartphone },
  { id: 'bank', label: 'Bank transfer', detail: 'Pay from your bank account', Icon: Building2 },
  { id: 'card', label: 'Debit / credit card', detail: 'Visa or Mastercard', Icon: CreditCard },
];

export const PENDING_REF_KEY = 'ofc.pendingPaymentRef';

export default function PaymentPage() {
  useDocumentTitle('Membership payment');
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const [method, setMethod] = useState('mobile_money');
  const [agreed, setAgreed] = useState(false);
  const [simulate, setSimulate] = useState('success');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // undefined while loading; null if the plan could not be loaded (the generic form is shown).
  const [plan, setPlan] = useState();
  const [rejected, setRejected] = useState(null);

  useEffect(() => {
    let live = true;
    authService.plan().then((p) => live && setPlan(p), () => live && setPlan(null));
    // After a rejected transfer, show why before the member pays again.
    authService.latestPayment(token).then(
      ({ payment }) => live && payment.manual && payment.status === 'failed' && setRejected(payment),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [token]);
  const manual = plan?.provider === 'manual' && plan.accounts?.length > 0;

  async function submitManual(data) {
    const { payment } = await authService.startPayment(token, data);
    sessionStorage.setItem(PENDING_REF_KEY, payment.reference);
    navigate(`/membership/status?ref=${payment.reference}`, { replace: true });
  }

  async function handlePay(e) {
    e.preventDefault();
    if (!agreed) return setError('Please accept the payment terms and refund policy to continue.');
    setError('');
    setSubmitting(true);
    try {
      const { payment } = await authService.startPayment(token, { method, simulate });
      sessionStorage.setItem(PENDING_REF_KEY, payment.reference);
      // The status page polls the payment and syncs the account status itself. Updating the user here
      // would make the route guard redirect before this navigation and drop ?ref.
      navigate(`/membership/status?ref=${payment.reference}`, { replace: true });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <>
      <Stepper current={2} />
      <h1 className="mt-8 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Activate your membership</h1>
      <p className="mt-2 text-muted">One payment, and you're a member for good.</p>

      {rejected && (
        <Alert tone="danger" title="Your last payment was not approved" className="mt-6">
          {rejected.failureReason || 'The transfer could not be matched.'} (Transaction ID {rejected.transactionId})
        </Alert>
      )}
      <Card className="mt-8 overflow-hidden">
          <div className="flex items-center justify-between bg-primary px-6 py-4 text-white">
            <span className="font-semibold">Membership summary</span>
            <Badge className="bg-white/20 text-white">One-time</Badge>
          </div>
          <dl className="divide-y divide-border px-6 text-sm">
            <div className="flex justify-between py-3"><dt className="text-muted">Member</dt><dd className="font-medium text-ink">{user?.fullName}</dd></div>
            <div className="flex justify-between py-3"><dt className="text-muted">Plan</dt><dd className="font-medium text-ink">Lifetime community membership</dd></div>
            <div className="flex justify-between py-3"><dt className="text-muted">Billing</dt><dd className="font-medium text-ink">Once — no renewals</dd></div>
            <div className="flex justify-between py-4 text-base"><dt className="font-semibold text-ink">Total</dt><dd className="font-bold text-ink">{formatMoney(plan?.amount ?? MEMBERSHIP_FEE, plan?.currency)}</dd></div>
          </dl>
      </Card>

      {plan === undefined ? (
        <div className="mt-8 flex justify-center" role="status"><Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Loading payment options" /></div>
      ) : manual ? (
        <ManualPaymentForm plan={plan} defaultName={user?.fullName} onSubmit={submitManual} />
      ) : (
      <form onSubmit={handlePay} className="mt-8 space-y-6">
        {/* Methods */}
        <fieldset>
          <legend className="text-sm font-semibold text-ink">Payment method</legend>
          <div className="mt-3 grid gap-3">
            {methods.map(({ id, label, detail, Icon }) => (
              <label
                key={id}
                className={cn(
                  'flex cursor-pointer items-center gap-4 rounded-xl border bg-white p-4 transition-colors',
                  method === id ? 'border-primary ring-4 ring-primary/10' : 'border-border hover:border-primary/40',
                )}
              >
                <input type="radio" name="method" value={id} checked={method === id} onChange={() => setMethod(id)} className="h-4 w-4 accent-primary" />
                <span className={cn('rounded-lg p-2', method === id ? 'bg-primary-soft text-primary' : 'bg-slate-100 text-muted')}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{label}</span>
                  <span className="block text-xs text-muted">{detail}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {/* Instructions */}
        <div className="rounded-xl bg-slate-50 p-4 text-sm text-muted">
          <p className="flex items-center gap-2 font-semibold text-ink"><Info className="h-4 w-4 text-primary" aria-hidden="true" />How it works</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>You'll be taken to our secure payment partner to pay {formatMoney(MEMBERSHIP_FEE)}.</li>
            <li>Approve the payment in your wallet, bank or card app.</li>
            <li>Come back here — we confirm the payment and activate your account.</li>
          </ol>
        </div>

        {(isMockApi || import.meta.env.DEV) && (
          <Alert tone="info" title="Development mode">
            <label className="mt-1 flex items-center gap-2">
              Simulate result:
              <select value={simulate} onChange={(e) => setSimulate(e.target.value)} className="rounded-md border border-border bg-white px-2 py-1 text-ink">
                <option value="success">Payment succeeds</option>
                <option value="failure">Payment fails</option>
              </select>
            </label>
          </Alert>
        )}
        {error && <Alert tone="danger">{error}</Alert>}

        <Checkbox
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          label={<>I understand this is a one-time, non-recurring payment and agree to the <Link to="/terms" className="font-medium text-primary hover:underline">payment terms</Link> and <Link to="/refund-policy" className="font-medium text-primary hover:underline">refund policy</Link>.</>}
        />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          <Lock className="h-4 w-4" aria-hidden="true" /> Continue to payment · {formatMoney(MEMBERSHIP_FEE)}
        </Button>
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" /> We never see or store your card, PIN or wallet credentials.
        </p>
      </form>
      )}
    </>
  );
}
