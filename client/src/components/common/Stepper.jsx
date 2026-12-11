import { Check } from 'lucide-react';
import { cn } from '../../utils/cn';

export const JOIN_STEPS = ['Account', 'Verify', 'Payment', 'Profile'];

/** Progress through the join flow (Flow A). `current` is a 0-based index. */
export function Stepper({ steps = JOIN_STEPS, current }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Sign-up progress">
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={step} className="flex flex-1 items-center gap-2" aria-current={active ? 'step' : undefined}>
            <span
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                done && 'bg-primary text-white',
                active && 'bg-primary-soft text-primary ring-2 ring-primary',
                !done && !active && 'bg-slate-100 text-muted',
              )}
            >
              {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : i + 1}
            </span>
            <span className={cn('hidden text-xs font-medium sm:inline', active ? 'text-ink' : 'text-muted')}>{step}</span>
            {i < steps.length - 1 && <span className={cn('h-px flex-1', done ? 'bg-primary' : 'bg-border')} />}
          </li>
        );
      })}
    </ol>
  );
}
