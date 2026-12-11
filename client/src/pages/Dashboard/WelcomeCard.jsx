import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Badge } from '../../components/common/Badge';
import { useAuth } from '../../context/AuthContext';

function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Greeting and membership card at the top of the member home.
 * Support points are not tracked yet, so no numbers are shown here.
 */
export function WelcomeCard() {
  const { user } = useAuth();
  const firstName = user.fullName.split(/\s+/)[0];
  return (
    <div className="px-4 sm:px-0">
      <p className="text-muted">{greeting()},</p>
      <p className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">{firstName}</p>
      <div className="mt-4 rounded-3xl bg-primary p-5 text-white sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <p className="text-white/75">Your support balance</p>
          <Badge tone="accent" className="px-3 py-1 text-sm">Active member</Badge>
        </div>
        <p className="mt-3 max-w-md text-sm text-white/85">
          Points for support you give and receive will appear here when challenges and support tasks go live.
        </p>
        {!(user.phoneVerified && user.emailVerified) && (
          <Link to="/app/verification" className="mt-4 flex items-center gap-2 rounded-2xl bg-primary-light px-4 py-3 text-sm font-medium hover:bg-primary-light/80">
            <ShieldAlert className="h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
            <span>Verify your {!user.phoneVerified && !user.emailVerified ? 'phone number and email' : !user.phoneVerified ? 'phone number' : 'email address'}</span>
            <span className="ml-auto text-secondary" aria-hidden="true">→</span>
          </Link>
        )}
      </div>
    </div>
  );
}
