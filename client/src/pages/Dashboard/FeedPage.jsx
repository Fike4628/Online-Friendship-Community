import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Newspaper, RefreshCw } from 'lucide-react';
import { PostComposer } from '../../components/posts/PostComposer';
import { PostCard } from '../../components/posts/PostCard';
import { PostSkeleton } from '../../components/posts/PostSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { Alert } from '../../components/common/Alert';
import { Button } from '../../components/common/Button';
import { FeedSidebar } from './FeedSidebar';
import { WelcomeCard } from './WelcomeCard';
import { useAuth } from '../../context/AuthContext';
import { postService } from '../../services/postService';
import { useInfiniteScroll } from '../../hooks/useInfiniteScroll';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const PAGE_SIZE = 10;

/** Member home: composer + infinite feed, with the right column on desktop (Screen 10). */
export default function FeedPage() {
  useDocumentTitle('Home');
  const { token } = useAuth();
  const [posts, setPosts] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState('');
  const [error, setError] = useState('');
  const busy = useRef(false);

  const loadFirst = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const res = await postService.feed(token, { limit: PAGE_SIZE });
      setPosts(res.posts);
      setCursor(res.nextCursor);
      setStatus('ready');
    } catch (err) {
      setError(err.message);
      setStatus('error');
    }
  }, [token]);

  useEffect(() => {
    loadFirst();
  }, [loadFirst]);

  const loadMore = useCallback(async () => {
    if (!cursor || busy.current) return;
    busy.current = true;
    setLoadingMore(true);
    setMoreError('');
    try {
      const res = await postService.feed(token, { cursor, limit: PAGE_SIZE });
      // A post created during this session may already be in the list.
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
  }, [cursor, token]);

  const sentinel = useInfiniteScroll(loadMore, status === 'ready' && Boolean(cursor) && !moreError);

  const update = (updated) => setPosts((list) => list.map((p) => (p.id === updated.id ? updated : p)));
  const remove = (id) => setPosts((list) => list.filter((p) => p.id !== id));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <section aria-label="Feed" className="mx-auto w-full max-w-2xl space-y-3 sm:space-y-4">
        <h1 className="sr-only">Home feed</h1>
        <WelcomeCard />
        <PostComposer onCreated={(post) => setPosts((list) => [post, ...list])} />

        {status === 'loading' && (
          <div role="status" aria-label="Loading posts" className="space-y-4">
            <PostSkeleton />
            <PostSkeleton />
          </div>
        )}

        {status === 'error' && (
          <div className="px-4 sm:px-0">
            <Alert tone="danger" title="We couldn't load the feed">{error}</Alert>
            <Button variant="outline" className="mt-3" onClick={loadFirst}><RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again</Button>
          </div>
        )}

        {status === 'ready' && posts.length === 0 && (
          <EmptyState icon={Newspaper} title="Start building your community" className="rounded-(--radius-card) border border-dashed border-border bg-white">
            No posts yet. Share what's on your mind — your post will be the first thing members see.
          </EmptyState>
        )}

        {posts.map((post) => (
          <PostCard key={post.id} post={post} onChange={update} onDelete={remove} />
        ))}

        {status === 'ready' && posts.length > 0 && (
          <div ref={sentinel} className="py-4 text-center text-sm text-muted">
            {loadingMore && (
              <span className="inline-flex items-center gap-2" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading more posts…</span>
            )}
            {moreError && (
              <span className="inline-flex flex-col items-center gap-2">
                {moreError}
                <Button size="sm" variant="outline" onClick={loadMore}>Try again</Button>
              </span>
            )}
            {!cursor && !loadingMore && "You're all caught up! 🎉"}
            {cursor && !loadingMore && !moreError && (
              <Button size="sm" variant="ghost" onClick={loadMore}>Load more posts</Button>
            )}
          </div>
        )}
      </section>
      <FeedSidebar />
    </div>
  );
}
