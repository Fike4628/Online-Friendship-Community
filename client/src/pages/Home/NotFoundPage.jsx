import { Compass } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function NotFoundPage() {
  useDocumentTitle('Page not found');
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <Compass className="h-12 w-12 text-primary" aria-hidden="true" />
      <p className="mt-4 text-sm font-semibold text-primary">404</p>
      <h1 className="mt-1 text-3xl font-bold text-ink">We couldn't find that page</h1>
      <p className="mt-3 text-muted">The link may be broken or the page may have moved.</p>
      <Button to="/" className="mt-8">Go to home</Button>
    </div>
  );
}
