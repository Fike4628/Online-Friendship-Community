import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';

const variants = {
  primary: 'bg-primary text-white hover:bg-primary-dark shadow-sm shadow-primary/20',
  secondary: 'bg-secondary text-primary hover:bg-secondary-dark',
  // Main call to action (amber), e.g. "Join now".
  accent: 'bg-secondary text-primary hover:bg-secondary-dark shadow-sm shadow-secondary/30',
  outline: 'border border-border bg-surface text-ink hover:border-primary/40 hover:text-primary',
  ghost: 'text-muted hover:bg-primary-soft hover:text-primary',
  danger: 'bg-danger text-white hover:bg-danger/90',
  success: 'bg-success text-white hover:bg-success/90',
  white: 'bg-white text-primary hover:bg-primary-soft',
  // Outline for dark green panels.
  onDark: 'border border-white/25 text-white hover:bg-white/10',
};
const sizes = {
  sm: 'h-9 px-3.5 text-sm gap-1.5',
  md: 'h-11 px-5 text-sm gap-2',
  lg: 'h-12 px-6 text-base gap-2',
  icon: 'h-10 w-10',
};

/**
 * Shared button (spec 9.1). Renders a <Link> when `to` is given.
 * `loading` disables the button and shows a spinner.
 */
export function Button({ variant = 'primary', size = 'md', to, loading, disabled, className, children, ...props }) {
  const classes = cn(
    'inline-flex items-center justify-center rounded-2xl font-semibold transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-60',
    variants[variant],
    sizes[size],
    className,
  );
  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    );
  }
  return (
    <button className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
