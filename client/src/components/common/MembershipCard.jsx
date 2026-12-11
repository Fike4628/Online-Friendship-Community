import { Check, ShieldCheck } from 'lucide-react';
import { Button } from './Button';
import { Badge } from './Badge';
import { formatMoney, MEMBERSHIP_FEE } from '../../utils/format';

export const MEMBERSHIP_BENEFITS = [
  'Social media support from members',
  'Challenges and competitions',
  'Online teamwork and projects',
  'Learning and skill sharing',
  'Job, freelance and business opportunities',
  'Points, rankings and badges',
];

/** The single 100 ETB one-time plan (Screen 03). */
export function MembershipCard({ ctaTo = '/register' }) {
  return (
    <div className="relative mx-auto w-full max-w-md rounded-3xl bg-primary p-1.5 shadow-2xl shadow-primary/20">
      <div className="rounded-[1.25rem] bg-white p-8">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-ink">One-time membership</h3>
          <Badge tone="primary">Lifetime access</Badge>
        </div>
        <p className="mt-6 flex items-baseline gap-2">
          <span className="font-display text-5xl font-bold tracking-tight text-ink">{MEMBERSHIP_FEE}</span>
          <span className="text-xl font-semibold text-muted">ETB</span>
        </p>
        <p className="mt-2 text-sm text-muted">Pay once to become a community member. No monthly fees.</p>
        <ul className="mt-8 space-y-3.5">
          {MEMBERSHIP_BENEFITS.map((b) => (
            <li key={b} className="flex items-start gap-3 text-sm text-ink">
              <span className="mt-0.5 rounded-full bg-success-soft p-0.5 text-success"><Check className="h-3.5 w-3.5" aria-hidden="true" /></span>
              {b}
            </li>
          ))}
        </ul>
        <Button to={ctaTo} variant="accent" size="lg" className="mt-8 w-full">Join now — Pay {MEMBERSHIP_FEE} ETB</Button>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" />
          Secure payment · {formatMoney(MEMBERSHIP_FEE)} total, one time only
        </p>
      </div>
    </div>
  );
}
