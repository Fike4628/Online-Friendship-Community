import { useEffect, useRef } from 'react';

/** Calls `onReach` when the returned ref's element scrolls into view (with a 600px head start). */
export function useInfiniteScroll(onReach, enabled) {
  const ref = useRef(null);
  const callback = useRef(onReach);
  callback.current = onReach;

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const observer = new IntersectionObserver((entries) => entries[0].isIntersecting && callback.current(), { rootMargin: '600px 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled]);

  return ref;
}
