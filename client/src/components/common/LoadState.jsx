import { RefreshCw } from 'lucide-react';
import { Alert } from './Alert';
import { Button } from './Button';
import { Skeleton } from './Skeleton';
import { cn } from '../../utils/cn';

/** Error with a retry button. */
export function ErrorState({ title = "We couldn't load this", message, onRetry, className }) {
  return (
    <div className={cn('px-4 sm:px-0', className)}>
      <Alert tone="danger" title={title}>{message}</Alert>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-3" onClick={() => onRetry()}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
        </Button>
      )}
    </div>
  );
}

/** Placeholder rows while a list loads. */
export function ListSkeleton({ rows = 3, className }) {
  return (
    <div role="status" aria-label="Loading" className={cn('space-y-3', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border border-border bg-white p-4">
          <Skeleton className="h-11 w-11 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
