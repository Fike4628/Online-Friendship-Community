import { cn } from '../../utils/cn';

/** Small red counter on icons ("3", "9+"). Renders nothing for 0. */
export function CountBadge({ count, className, label }) {
  if (!count) return null;
  return (
    <span className={cn('inline-flex min-w-[1.15rem] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-[1.15rem] text-white', className)}>
      {count > 9 ? '9+' : count}
      {label && <span className="sr-only"> {label}</span>}
    </span>
  );
}
