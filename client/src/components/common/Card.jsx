import { cn } from '../../utils/cn';

export function Card({ as: Tag = 'div', className, children, ...props }) {
  return (
    <Tag className={cn('rounded-(--radius-card) border border-border bg-surface', className)} {...props}>
      {children}
    </Tag>
  );
}
