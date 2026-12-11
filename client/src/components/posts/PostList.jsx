import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { PostCard } from './PostCard';
import { PostSkeleton } from './PostSkeleton';
import { ErrorState } from '../common/LoadState';
import { Button } from '../common/Button';
import { useInfiniteScroll } from '../../hooks/useInfiniteScroll';

/**
 * Cursor-paged list of posts. `load(cursor)` returns { posts, nextCursor }.
 * `empty` is shown when there are none; `prepend` lets a parent add a new post at the top.
 */
export function PostList({ load, empty, reloadKey, newPost, onSavedChange }) {
  const [posts, setPosts] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const busy = useRef(false);
  const loader = useRef(load);
  loader.current = load;

  const first = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await loader.current(null);
      setPosts(res.posts);
      setCursor(res.nextCursor);
      setStatus('ready');
    } catch (err) {
      setError(err.message);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    first();
  }, [first, reloadKey]);

  useEffect(() => {
    if (newPost) setPosts((list) => (list.some((p) => p.id === newPost.id) ? list : [newPost, ...list]));
  }, [newPost]);

  const more = useCallback(async () => {
    if (!cursor || busy.current) return;
    busy.current = true;
    setLoadingMore(true);
    setMoreError('');
    try {
      const res = await loader.current(cursor);
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...res.posts.filter((p) => !seen.has(p.id))];
      });
      setCursor(res.nextCursor);
    } catch (err) {
      setMoreError(err.message);
    } finally {
      busy.current = false;
      setLoadingMore(false);
    }
  }, [cursor]);

  const sentinel = useInfiniteScroll(more, status === 'ready' && Boolean(cursor) && !moreError);

  if (status === 'loading') return <div role="status" aria-label="Loading posts" className="space-y-4"><PostSkeleton /><PostSkeleton /></div>;
  if (status === 'error') return <ErrorState title="We couldn't load the posts" message={error} onRetry={first} />;
  if (posts.length === 0) return empty;

  return (
    <div className="space-y-3 sm:space-y-4">
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          onChange={(u) => setPosts((list) => list.map((p) => (p.id === u.id ? u : p)))}
          onDelete={(id) => setPosts((list) => list.filter((p) => p.id !== id))}
          onSavedChange={onSavedChange}
        />
      ))}
      <div ref={sentinel} className="py-3 text-center text-sm text-muted">
        {loadingMore && <span className="inline-flex items-center gap-2" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading more…</span>}
        {moreError && (
          <span className="inline-flex flex-col items-center gap-2">{moreError}<Button size="sm" variant="outline" onClick={more}>Try again</Button></span>
        )}
        {cursor && !loadingMore && !moreError && <Button size="sm" variant="ghost" onClick={more}>Load more</Button>}
      </div>
    </div>
  );
}
