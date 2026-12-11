import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

/** Previous / next with "Page x of y" for paged lists. */
export function Pagination({ page, totalPages, total, onChange, className }) {
  if (!totalPages || totalPages <= 1) return total != null ? <p className={`text-sm text-muted ${className ?? ''}`}>{total} {total === 1 ? 'result' : 'results'}</p> : null;
  return (
    <nav aria-label="Pages" className={`flex flex-wrap items-center justify-between gap-3 ${className ?? ''}`}>
      <p className="text-sm text-muted">
        Page {page} of {totalPages}{total != null && ` · ${total} results`}
      </p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous
        </Button>
        <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
          Next <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
