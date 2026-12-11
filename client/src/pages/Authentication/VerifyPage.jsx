import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BadgeCheck, Clock, MailCheck, Smartphone } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Alert } from '../../components/common/Alert';
import { Stepper } from '../../components/common/Stepper';
import { OtpInput } from '../../components/forms/OtpInput';
import { useAuth } from '../../context/AuthContext';
import { authService, isMockApi } from '../../services/authService';
import { MOCK_OTP } from '../../services/mockBackend';
import { maskContact } from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const CODE_LIFETIME = 5 * 60; // seconds (server: OTP_EXPIRY_MINUTES)
const RESEND_COOLDOWN = 60;

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function VerifyPage() {
  useDocumentTitle('Verify your contact');
  const navigate = useNavigate();
  const { token, user, setUser, signOut } = useAuth();
  const [code, setCode] = useState('');
  const [state, setState] = useState('waiting'); // waiting | verifying | incorrect | expired | verified
  const [error, setError] = useState('');
  const [expiresIn, setExpiresIn] = useState(CODE_LIFETIME);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    const t = setInterval(() => {
      setExpiresIn((s) => Math.max(s - 1, 0));
      setCooldown((s) => Math.max(s - 1, 0));
    }, 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (expiresIn === 0 && state !== 'verified') setState('expired');
  }, [expiresIn, state]);

  const isPhone = !user?.contact.includes('@');

  async function verify(e) {
    e?.preventDefault();
    if (code.length < 6 || state === 'expired') return;
    setState('verifying');
    setError('');
    try {
      const { user: updated } = await authService.verifyContact(token, code);
      setState('verified');
      setTimeout(() => {
        setUser(updated);
        navigate('/membership/payment', { replace: true });
      }, 1200);
    } catch (err) {
      // An expired, used-up or locked code can only be fixed by requesting a new one.
      if (err.code === 'CODE_EXPIRED' || err.code === 'TOO_MANY_ATTEMPTS') {
        setState('expired');
        setCooldown(0);
      } else {
        setState('incorrect');
      }
      setError(err.message);
    }
  }

  async function resend() {
    setResent(false);
    try {
      await authService.resendCode(token);
    } catch (err) {
      setState('incorrect');
      setError(err.message);
      return;
    }
    setCode('');
    setState('waiting');
    setError('');
    setExpiresIn(CODE_LIFETIME);
    setCooldown(RESEND_COOLDOWN);
    setResent(true);
  }

  function changeContact() {
    signOut();
    navigate('/register', { replace: true });
  }

  if (state === 'verified') {
    return (
      <Card className="p-8 text-center sm:p-10">
        <BadgeCheck className="mx-auto h-14 w-14 text-success" aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-bold text-ink">Contact verified!</h1>
        <p className="mt-2 text-muted">Taking you to the membership payment…</p>
      </Card>
    );
  }

  return (
    <>
      <Stepper current={1} />
      <Card className="mt-8 p-6 sm:p-10">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          {isPhone ? <Smartphone className="h-7 w-7" aria-hidden="true" /> : <MailCheck className="h-7 w-7" aria-hidden="true" />}
        </span>
        <h1 className="mt-5 text-center text-2xl font-bold text-ink">Verify your {isPhone ? 'phone number' : 'email'}</h1>
        <p className="mt-2 text-center text-muted">
          We sent a 6-digit code to <span className="font-semibold text-ink">{maskContact(user?.contact)}</span>. Enter it below to confirm it's you.
        </p>

        <form onSubmit={verify} className="mt-8 space-y-5">
          {isMockApi && <Alert tone="info" title="Development mode">Use code {MOCK_OTP}.</Alert>}
          {!isMockApi && import.meta.env.DEV && <Alert tone="info" title="Development mode">Without SMS/email credentials configured, your code is printed in the API server console.</Alert>}
          {resent && state === 'waiting' && <Alert tone="success">A new code is on its way.</Alert>}
          {state === 'incorrect' && <Alert tone="danger">{error}</Alert>}
          {state === 'expired' && <Alert tone="warning" title="Request a new code">{error || 'This code has expired. Request a new code to continue.'}</Alert>}

          <OtpInput
            value={code}
            onChange={(v) => {
              setCode(v);
              if (state === 'incorrect') setState('waiting');
            }}
            error={state === 'incorrect'}
            disabled={state === 'expired' || state === 'verifying'}
          />
          {state !== 'expired' && (
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Code expires in {mmss(expiresIn)}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" loading={state === 'verifying'} disabled={code.length < 6 || state === 'expired'}>
            Verify
          </Button>
        </form>

        <div className="mt-6 flex flex-col items-center gap-2 text-sm">
          <p className="text-muted">
            Didn't get a code?{' '}
            {cooldown > 0 && state !== 'expired' ? (
              <span>Resend in {cooldown}s</span>
            ) : (
              <button onClick={resend} className="font-semibold text-primary hover:underline">Resend code</button>
            )}
          </p>
          <button onClick={changeContact} className="text-muted underline-offset-2 hover:text-ink hover:underline">
            Use a different email or phone
          </button>
        </div>
      </Card>
    </>
  );
}
