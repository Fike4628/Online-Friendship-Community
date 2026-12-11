import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { cn } from '../../utils/cn';

/** 1–4 images. A single image keeps its aspect ratio; several form a grid. */
export function PostMedia({ media, authorName }) {
  if (!media.length) return null;
  const single = media.length === 1;
  return (
    <div className={cn('grid gap-1 overflow-hidden bg-slate-100', !single && 'grid-cols-2', media.length === 3 && 'grid-rows-2')}>
      {media.map((m, i) => (
        <MediaImage
          key={m.id}
          item={m}
          alt={`Photo ${i + 1} of ${media.length} shared by ${authorName}`}
          className={cn(single ? 'max-h-[560px] w-full object-contain' : 'aspect-square h-full w-full object-cover', media.length === 3 && i === 0 && 'row-span-2 aspect-auto')}
          style={single ? { aspectRatio: `${m.width} / ${m.height}` } : undefined}
        />
      ))}
    </div>
  );
}

function MediaImage({ item, alt, className, style }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex aspect-video items-center justify-center gap-2 text-sm text-muted">
        <ImageOff className="h-5 w-5" aria-hidden="true" /> Image unavailable
      </div>
    );
  }
  return <img src={item.url} alt={alt} loading="lazy" decoding="async" className={className} style={style} onError={() => setFailed(true)} />;
}
