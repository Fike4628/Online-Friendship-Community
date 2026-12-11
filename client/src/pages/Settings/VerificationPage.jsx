import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { VerificationCard } from '../../components/verification/VerificationCard';
import { Alert } from '../../components/common/Alert';
import { Button } from '../../components/common/Button';
import { Skeleton } from '../../components/common/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { verificationService } from '../../services/verificationService';
import { isMockApi } from '../../services/authService';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

/** Phone and email verification dashboard (/app/verification). */
export default function VerificationPage() {
  useDocumentTitle('Phone & email verification');
  const { token, setUser } = useAuth();
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setStatus(await verificationService.status(token));
    } catch (err) {
      setError(err.message);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const update = (type) => (verification) => setStatus((s) => ({ ...s, [type]: verification }));

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-0">
      <div className="flex items-start gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-secondary">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Phone &amp; email verification</h1>
          <p className="mt-1 text-muted">Verified contacts keep your account secure and let members trust who they are working with.</p>
        </div>
      </div>

      {isMockApi && (
        <Alert tone="warning" className="mt-6">Verification needs the real API. Set VITE_USE_MOCK_API=false to use this page.</Alert>
      )}

      {error && (
        <div className="mt-6">
          <Alert tone="danger" title="We couldn't load your verification status">{error}</Alert>
          <Button variant="outline" className="mt-3" onClick={load}><RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again</Button>
        </div>
      )}

      {!status && !error && (
        <div className="mt-8 grid gap-5 md:grid-cols-2" role="status" aria-label="Loading verification status">
          {[0, 1].map((i) => <Skeleton key={i} className="h-72 rounded-(--radius-card)" />)}
        </div>
      )}

      {status && (
        <div className="mt-8 grid items-start gap-5 md:grid-cols-2">
          {['phone', 'email'].map((type) => (
            <VerificationCard
              key={type}
              type={type}
              data={status[type]}
              maxAttempts={status.settings.maxAttempts}
              onChange={update(type)}
              onVerified={setUser}
              onRefresh={load}
            />
          ))}
        </div>
      )}

      {status && (
        <p className="mt-6 text-sm text-muted">
          Codes expire after {status.settings.expiryMinutes} minutes and can be resent every {status.settings.resendSeconds} seconds. Never share a code with anyone,
          including people who say they are from our team.
        </p>
      )}
    </div>
  );
}
