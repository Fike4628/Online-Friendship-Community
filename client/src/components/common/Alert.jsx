import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import { cn } from '../../utils/cn';

const tones = {
  info: { cls: 'border-primary/20 bg-primary-soft text-primary-dark', Icon: Info },
  success: { cls: 'border-success/20 bg-success-soft text-success', Icon: CheckCircle2 },
  warning: { cls: 'border-warning/20 bg-warning-soft text-warning', Icon: TriangleAlert },
  danger: { cls: 'border-danger/20 bg-danger-soft text-danger', Icon: AlertCircle },
};

export function Alert({ tone = 'info', title, children, className }) {
  const { cls, Icon } = tones[tone];
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-xl border p-3.5 text-sm', cls, className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5', 'opacity-90')}>{children}</div>}
      </div>
    </div>
  );
}
