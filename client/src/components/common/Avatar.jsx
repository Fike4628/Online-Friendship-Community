import { useState } from 'react';
import { cn } from '../../utils/cn';

// Brand-friendly fills; all pair with dark green initials (contrast >= 7:1).
const palette = ['bg-secondary', 'bg-mint', 'bg-primary-soft', 'bg-secondary-soft', 'bg-[#cfe3f0]', 'bg-[#f3d6c9]'];
const sizes = { xs: 'h-7 w-7 text-[10px]', sm: 'h-9 w-9 text-xs', md: 'h-11 w-11 text-sm', lg: 'h-16 w-16 text-lg', xl: 'h-24 w-24 text-2xl' };

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';
}

/** Profile photo, or coloured initials when there is none (or it fails to load). */
export function Avatar({ name, src, size = 'md', className, ring }) {
  const [failed, setFailed] = useState(null);
  const color = palette[[...(name || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % palette.length];
  return src && failed !== src ? (
    <img
      src={src}
      alt={name}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(src)}
      className={cn('shrink-0 rounded-full bg-slate-100 object-cover', sizes[size], ring && 'ring-2 ring-white', className)}
    />
  ) : (
    <span
      role="img"
      aria-label={name}
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-primary', color, sizes[size], ring && 'ring-2 ring-white', className)}
    >
      {initials(name)}
    </span>
  );
}
