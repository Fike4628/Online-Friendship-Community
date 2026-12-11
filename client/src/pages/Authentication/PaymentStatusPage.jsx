import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, Copy, Hourglass, LifeBuoy, Loader2, RotateCcw, XCircle } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Alert } from '../../components/common/Alert';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import { formatDateTime, formatMoney } from '../../utils/format';
import { PENDING_REF_KEY } from './PaymentPage';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const view = {
  pending: {
    Icon: Clock, iconCls: 'bg-warning-soft text-warning', badge: ['warning', 'Pending'],
    title: "We're verifying your payment",
    text: 'This usually takes a few moments. You can keep this page open — it updates automatically.',
  },
  confirmed: {
    Icon: CheckCircle2, iconCls: 'bg-success-soft text-success', badge: ['success', 'Confirmed'],
    title: 'Membership activated!',
    text: 'Welcome to the community. Let’s set up your profile so friends can find you.',
  },
  failed: {
    Icon: XCircle, iconCls: 'bg-danger-soft text-danger', badge: ['danger', 'Failed'],
    title: 'Payment was not completed',
    text: 'You have not been charged. You can try again, or contact support with the reference below.',
  },
};

// A bank or telebirr transfer waits for an administrator, so it is checked less often.
const manualView = {
  pending: {
    ...view.pending, Icon: Hourglass, badge: ['warning', 'Awaiting approval'],
    title: 'Waiting for admin approval',
    text: 'We have your transfer details. An administrator will check the payment and activate your membership. This page updates automatically.',
  },
  failed: {
    ...view.failed, badge: ['danger', 'Not approved'],
    title: 'Payment was not approved',
    text: 'We could not match your transfer. Check the details below and submit again, or contact support.',
  },
};

const METHOD_LABEL = { cbe: 'CBE', telebirr: 'telebirr' };
const POLL_MS = 2000;
const MANUAL_POLL_MS = 15000;

export default function PaymentStatusPage() {
  useDocumentTitle('Payment status');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Read once: the stored reference is cleared when the payment settles, but this page still needs it.
  const [reference, setReference] = useState(() => params.get('ref') || sessionStorage.getItem(PENDING_REF_KEY));
  // Without a stored reference (another device, cleared storage), ask for the member's latest payment.
  const [missing, setMissing] = useState(false);
  const { token, setUser } = useAuth();
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const manualRef = useRef(false);

  const load = useCallback(async () => {
    try {
      const res = reference ? await authService.getPayment(token, reference) : await authService.latestPayment(token);
      if (!reference) setReference(res.payment.reference);
      setPayment(res.payment);
      manualRef.current = Boolean(res.payment.manual);
      setError('');
      if (res.payment.status !== 'pending') {
        sessionStorage.removeItem(PENDING_REF_KEY);
        setUser(res.user);
      }
      return res.payment.status;
    } catch (err) {
      if (!reference && err.status === 404) {
        setMissing(true);
        return 'missing';
      }
      setError(err.message);
      return 'error';
    }
  }, [token, reference, setUser]);

  useEffect(() => {
    let timer;
    let stopped = false;
    const tick = async () => {
      const status = await load();
      if (!stopped && (status === 'pending' || status === 'error')) timer = setTimeout(tick, manualRef.current ? MANUAL_POLL_MS : POLL_MS);
    };
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [load]);

  if (missing) {
    return (
      <Card className="p-8 text-center">
        <p className="text-muted">We couldn't find a payment in progress.</p>
        <Button to="/membership/payment" className="mt-6">Go to payment</Button>
      </Card>
    );
  }
  if (!payment) {
    return (
      <Card className="flex flex-col items-center p-10" role="status">
        <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
        <p className="mt-3 text-sm text-muted">Checking your payment…</p>
        {error && <Alert tone="danger" className="mt-6">{error}</Alert>}
      </Card>
    );
  }

  const v = (payment.manual && manualView[payment.status]) || view[payment.status];
  const copyRef = async () => {
    await navigator.clipboard?.writeText(payment.reference);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Card className="p-6 sm:p-10" aria-live="polite">
      <span className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${v.iconCls}`}>
        {payment.status === 'pending' && !payment.manual ? <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" /> : <v.Icon className="h-8 w-8" aria-hidden="true" />}
      </span>
      <h1 className="mt-5 text-center text-2xl font-bold text-ink">{v.title}</h1>
      <p className="mx-auto mt-2 max-w-sm text-center text-muted">{v.text}</p>

      <dl className="mt-8 divide-y divide-border rounded-xl border border-border text-sm">
        <div className="flex items-center justify-between px-4 py-3">
          <dt className="text-muted">Status</dt>
          <dd><Badge tone={v.badge[0]}>{v.badge[1]}</Badge></dd>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <dt className="text-muted">Transaction reference</dt>
          <dd className="flex items-center gap-2 font-mono font-medium text-ink">
            {payment.reference}
            <button onClick={copyRef} className="rounded p-1 text-muted hover:text-primary" aria-label="Copy reference">
              <Copy className="h-3.5 w-3.5" />
            </button>
            {copied && <span className="text-xs font-sans text-success">Copied</span>}
          </dd>
        </div>
        <div className="flex justify-between px-4 py-3"><dt className="text-muted">Amount</dt><dd className="font-medium text-ink">{formatMoney(payment.amount, payment.currency)}</dd></div>
        {payment.manual && (
          <>
            <div className="flex justify-between gap-3 px-4 py-3"><dt className="text-muted">Paid with</dt><dd className="font-medium text-ink">{METHOD_LABEL[payment.method] ?? payment.method}</dd></div>
            <div className="flex justify-between gap-3 px-4 py-3"><dt className="text-muted">Transaction ID</dt><dd className="break-all text-right font-mono font-medium text-ink">{payment.transactionId}</dd></div>
            <div className="flex justify-between gap-3 px-4 py-3"><dt className="text-muted">Sender</dt><dd className="text-right font-medium text-ink">{payment.payerName}</dd></div>
          </>
        )}
        <div className="flex justify-between px-4 py-3"><dt className="text-muted">Date</dt><dd className="font-medium text-ink">{formatDateTime(payment.confirmedAt || payment.createdAt)}</dd></div>
      </dl>
      {payment.status === 'failed' && payment.failureReason && (
        <Alert tone="danger" title="Reason" className="mt-4">{payment.failureReason}</Alert>
      )}

      <div className="mt-8 flex flex-col gap-3">
        {payment.status === 'confirmed' && <Button size="lg" onClick={() => navigate('/onboarding', { replace: true })}>Set up my profile</Button>}
        {payment.status === 'failed' && (
          <>
            <Button size="lg" to="/membership/payment"><RotateCcw className="h-4 w-4" aria-hidden="true" /> {payment.manual ? 'Submit again' : 'Try again'}</Button>
            <Button size="lg" variant="outline" to="/help"><LifeBuoy className="h-4 w-4" aria-hidden="true" /> Contact support</Button>
          </>
        )}
        {payment.status === 'pending' && (
          <p className="text-center text-xs text-muted">
            {payment.manual ? 'You can close this page and sign in later to check. You will enter the community as soon as the payment is approved.' : "Taking longer than expected? We'll notify you as soon as it's confirmed."}
          </p>
        )}
      </div>
    </Card>
  );
}
