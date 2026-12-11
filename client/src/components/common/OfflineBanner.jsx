import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

/** Spec section 10: offline state shows an indicator. */
export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-ink px-4 py-2 text-sm text-white">
      <WifiOff className="h-4 w-4" aria-hidden="true" />
      You're offline. Some features are unavailable until your connection returns.
    </div>
  );
}
