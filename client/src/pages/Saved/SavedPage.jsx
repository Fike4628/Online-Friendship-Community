import { useState } from 'react';
import { Bookmark } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/LoadState';
import { PostCard } from '../../components/posts/PostCard';
import { PostSkeleton } from '../../components/posts/PostSkeleton';
import { useAuth } from '../../context/AuthContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { community } from '../../services/communityService';

/** Posts the member saved (only ones they can still see). */
export default function SavedPage() {
  useDocumentTitle('Saved posts');
  const { token } = useAuth();
  const [page, setPage] = useState(1);
  const [posts, setPosts] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const { status, error, reload } = useResource(async () => {
    const res = await community.saved(token, page);
    setPosts((list) => (page === 1 ? res.posts : [...list, ...res.posts.filter((p) => !list.some((x) => x.id === p.id))]));
    setHasMore(res.hasMore);
  }, [page]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Saved posts" description="Posts you saved to read later. Only you can see this list." />
      {status === 'loading' && page === 1 && <div role="status" aria-label="Loading saved posts" className="space-y-4"><PostSkeleton /><PostSkeleton /></div>}
      {status === 'error' && <ErrorState message={error} onRetry={reload} />}
      {status === 'ready' && posts.length === 0 && (
        <EmptyState icon={Bookmark} title="Nothing saved yet" className="rounded-(--radius-card) border border-dashed border-border bg-white" action={<Button size="sm" to="/app">Go to the feed</Button>}>
          Open the ••• menu on any post and choose “Save post”.
        </EmptyState>
      )}
      <div className="space-y-3 sm:space-y-4">
        {posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            onChange={(u) => setPosts((list) => list.map((p) => (p.id === u.id ? u : p)))}
            onDelete={(id) => setPosts((list) => list.filter((p) => p.id !== id))}
            onSavedChange={(id, saved) => !saved && setPosts((list) => list.filter((p) => p.id !== id))}
          />
        ))}
      </div>
      {hasMore && <div className="text-center"><Button variant="ghost" size="sm" loading={status === 'loading'} onClick={() => setPage((p) => p + 1)}>Load more</Button></div>}
    </div>
  );
}
