import { Outlet } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { Logo } from '../components/common/Logo';
import { useAuth } from '../context/AuthContext';

/** Centered layout for the post-signup steps: verification, payment, onboarding. */
export function FlowLayout() {
  const { signOut, user } = useAuth();
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <Logo />
          {user && (
            <button onClick={signOut} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-muted hover:text-ink">
              <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
            </button>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-8 sm:py-12">
        <Outlet />
      </main>
    </div>
  );
}
