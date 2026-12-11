import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { community } from '../services/communityService';

const CountersContext = createContext({ counters: { notifications: 0, messages: 0, friendRequests: 0 }, refresh: () => {} });
const POLL_MS = 30_000;

/**
 * Unread notifications, unread messages and pending friend requests for the badges.
 * Refreshed every 30 seconds while the tab is visible, and on demand (refresh()).
 */
export function CountersProvider({ children }) {
  const { token } = useAuth();
  const [counters, setCounters] = useState({ notifications: 0, messages: 0, friendRequests: 0 });

  const refresh = useCallback(() => {
    if (!token) return;
    community.counters(token).then(setCounters).catch(() => {});
  }, [token]);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => document.visibilityState === 'visible' && refresh(), POLL_MS);
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const value = useMemo(() => ({ counters, refresh }), [counters, refresh]);
  return <CountersContext.Provider value={value}>{children}</CountersContext.Provider>;
}

export const useCounters = () => useContext(CountersContext);
