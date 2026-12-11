import { cn } from '../../utils/cn';

const tones = {
  primary: 'bg-primary-soft text-primary',
  secondary: 'bg-secondary-soft text-secondary-ink',
  accent: 'bg-secondary text-primary',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-slate-100 text-muted',
};

export function Badge({ tone = 'primary', className, children }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', tones[tone], className)}>
      {children}
    </span>
  );
}
