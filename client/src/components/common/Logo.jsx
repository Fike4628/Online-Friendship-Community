import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn';

export function LogoMark({ className }) {
  return <img src="/icons/icon.svg" alt="" className={cn('h-9 w-9 rounded-xl', className)} />;
}

export function Logo({ to = '/', light, className }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2.5 font-display font-bold tracking-tight', className)} aria-label="Online Friendship Community home">
      <LogoMark />
      <span className={cn('text-lg leading-none', light ? 'text-white' : 'text-ink')}>
        Friendship<span className={light ? 'text-secondary' : 'text-primary'}>Community</span>
      </span>
    </Link>
  );
}
