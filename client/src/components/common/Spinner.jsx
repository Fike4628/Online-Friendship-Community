import { Loader2 } from 'lucide-react';

export function FullPageSpinner({ label = 'Loading…' }) {
  return (
    <div className="flex min-h-dvh items-center justify-center" role="status">
      <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
