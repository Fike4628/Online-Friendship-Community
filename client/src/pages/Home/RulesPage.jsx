import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { Skeleton } from '../../components/common/Skeleton';
import { Alert } from '../../components/common/Alert';
import { useCommunityRules } from '../../hooks/useCommunityRules';
import { penalties } from './content';

function Loading({ rows }) {
  return (
    <div className="mt-4 space-y-3" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
    </div>
  );
}

function RuleItem({ n, title, text }) {
  return (
    <li className="flex gap-4 rounded-2xl border border-border bg-white p-4 sm:p-5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft font-display text-lg font-bold text-primary">{n}</span>
      <span>
        <span className="block text-lg font-semibold text-ink">{title}</span>
        <span className="text-muted">{text}</span>
      </span>
    </li>
  );
}

/** Rules & conditions (public). Also served at /guidelines. */
export default function RulesPage() {
  useDocumentTitle('Rules & conditions');
  const navigate = useNavigate();
  const { user } = useAuth();
  // Kept up to date by the administrators (Admin → Rules).
  const { status, conditions, rules } = useCommunityRules();

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:px-6 lg:py-16">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-border bg-white text-ink hover:border-primary/40"
          aria-label="Go back"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </button>
        <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">Rules &amp; conditions</h1>
      </div>
      <p className="mt-5 text-lg text-muted">
        Our community works because everyone gives and receives support fairly. Please read before joining.
      </p>

      {status === 'error' && (
        <Alert tone="danger" className="mt-8" title="We couldn't load the rules">Check your connection and reload the page.</Alert>
      )}

      <h2 className="mt-10 text-sm font-semibold uppercase tracking-wider text-secondary-ink">Membership conditions</h2>
      {status === 'loading' ? <Loading rows={2} /> : (
        <ol className="mt-4 space-y-3">
          {conditions.map((c, i) => <RuleItem key={`${i}-${c.title}`} n={i + 1} {...c} />)}
        </ol>
      )}

      <h2 className="mt-10 text-sm font-semibold uppercase tracking-wider text-secondary-ink">Community rules</h2>
      {status === 'loading' ? <Loading rows={4} /> : (
        <ol className="mt-4 space-y-3">
          {rules.map((r, i) => <RuleItem key={`${i}-${r.title}`} n={i + 1} {...r} />)}
        </ol>
      )}

      <section className="mt-6 rounded-3xl bg-primary p-6 text-white" aria-labelledby="penalties">
        <h2 id="penalties" className="font-sans text-lg font-semibold text-secondary">If rules are broken</h2>
        <ol className="mt-4 grid grid-cols-3 gap-3 text-center">
          {penalties.map((p) => (
            <li key={p.step} className="rounded-2xl bg-primary-light px-2 py-3">
              <span className="block">{p.step}</span>
              <span className="text-lg font-bold">{p.label}</span>
            </li>
          ))}
        </ol>
      </section>

      {!user && (
        <Button to="/register" variant="accent" size="lg" className="mt-10 h-16 w-full text-lg">I agree to the rules</Button>
      )}
    </div>
  );
}
