import { SearchX } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { Button } from '../../components/common/Button';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

/** Unknown address inside the member area. */
export default function AppNotFoundPage() {
  useDocumentTitle('Page not found');
  return (
    <div className="mx-auto max-w-2xl">
      <EmptyState icon={SearchX} title="Page not found" className="rounded-(--radius-card) border border-border bg-white" action={<Button to="/app" variant="outline">Back to feed</Button>}>
        This page doesn't exist or was moved.
      </EmptyState>
    </div>
  );
}
