import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth, homeRouteFor } from '../context/AuthContext';
import { FullPageSpinner } from '../components/common/Spinner';

/**
 * Only lets an account through when `allow(user)` is true;
 * otherwise sends it to the step its status calls for.
 */
export function RequireAccount({ allow }) {
  const { user, loading, sessionExpired } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname, expired: sessionExpired }} />;
  if (!allow(user)) return <Navigate to={homeRouteFor(user)} replace />;
  return <Outlet />;
}

/** Login and register are for signed-out visitors only. */
export function GuestOnly() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (user) return <Navigate to={homeRouteFor(user)} replace />;
  return <Outlet />;
}

export const is = {
  unverified: (u) => u.role === 'member' && u.status === 'unverified',
  payable: (u) => u.role === 'member' && u.status === 'awaiting_payment',
  // Status page stays reachable after a failure so the member can read the result.
  checkingPayment: (u) => u.role === 'member' && ['payment_pending', 'awaiting_payment', 'active'].includes(u.status),
  onboarding: (u) => u.role === 'member' && u.status === 'active' && !u.onboarded,
  member: (u) => u.status === 'active' && (u.role !== 'member' || u.onboarded),
  admin: (u) => u.role === 'admin',
  moderator: (u) => u.role === 'moderator' || u.role === 'admin',
  staff: (u) => u.role === 'moderator' || u.role === 'admin',
};
