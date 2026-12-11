import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/authService';
import { setUnauthorizedHandler } from '../services/api';

const AuthContext = createContext(null);
const TOKEN_KEY = 'ofc.token';

/**
 * Where an account should land, based on its status and role
 * (Screen 05: "Redirect users based on account status and role").
 */
export function homeRouteFor(user) {
  if (!user) return '/login';
  if (user.role === 'admin') return '/admin';
  if (user.role === 'moderator') return '/admin';
  switch (user.status) {
    case 'unverified':
      return '/verify';
    case 'awaiting_payment':
      return '/membership/payment';
    case 'payment_pending':
      return '/membership/status';
    case 'active':
      return user.onboarded ? '/app' : '/onboarding';
    default:
      return '/login';
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    authService
      .me(token)
      .then(({ user }) => !cancelled && setUser(user))
      .catch(() => !cancelled && signOut())
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Set when the server rejects the session, so the login page can explain why.
  const [sessionExpired, setSessionExpired] = useState(false);

  const startSession = useCallback((session, remember = true) => {
    setSessionExpired(false);
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, session.token);
    setToken(session.token);
    setUser(session.user);
    return session.user;
  }, []);

  // After a password change the server issues a new token (older ones stop working).
  const replaceToken = useCallback((next) => {
    (localStorage.getItem(TOKEN_KEY) ? localStorage : sessionStorage).setItem(TOKEN_KEY, next);
    setToken(next);
  }, []);

  const signOut = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSessionExpired(true);
      signOut();
    });
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      sessionExpired,
      setUser,
      replaceToken,
      signOut,
      register: async (data) => startSession(await authService.register(data)),
      login: async ({ remember, ...data }) => startSession(await authService.login(data), remember),
    }),
    [token, user, loading, sessionExpired, signOut, startSession, replaceToken],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
