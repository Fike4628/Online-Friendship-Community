import { ChevronDown } from 'lucide-react';

/** FAQ accordion on native <details> so it works with keyboard and without JS. */
export function Accordion({ items }) {
  return (
    <div className="divide-y divide-border rounded-2xl border border-border bg-white">
      {items.map(({ q, a }) => (
        <details key={q} className="group px-5 py-1 sm:px-6">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left font-medium text-ink [&::-webkit-details-marker]:hidden">
            {q}
            <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <p className="pb-5 text-sm leading-relaxed text-muted">{a}</p>
        </details>
      ))}
    </div>
  );
}
