import { cn } from '../../utils/cn';

/** Horizontal tabs that scroll on small screens. `tabs`: [{ id, label, count }]. */
export function Tabs({ tabs, value, onChange, label, className }) {
  return (
    <div role="tablist" aria-label={label} className={cn('flex gap-1 overflow-x-auto pb-1', className)}>
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            'inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors',
            value === t.id ? 'bg-primary text-white' : 'bg-white text-muted ring-1 ring-border hover:text-ink',
          )}
        >
          {t.label}
          {t.count > 0 && (
            <span className={cn('rounded-full px-1.5 text-xs', value === t.id ? 'bg-secondary text-primary' : 'bg-primary-soft text-primary')}>{t.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}
