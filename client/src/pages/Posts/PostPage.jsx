import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileX } from 'lucide-react';
import { PostCard } from '../../components/posts/PostCard';
import { PostSkeleton } from '../../components/posts/PostSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { Button } from '../../components/common/Button';
import { useAuth } from '../../context/AuthContext';
import { postService } from '../../services/postService';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

/** A single post, opened from a shared link or a post's timestamp. */
export default function PostPage() {
  useDocumentTitle('Post');
  const { postId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [post, setPost] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setPost(null);
    setError(null);
    postService
      .get(token, postId)
      .then((r) => setPost(r.post))
      .catch((err) => setError(err));
  }, [token, postId]);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="ml-2 sm:ml-0"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back</Button>
      {!post && !error && <PostSkeleton />}
      {error && (
        <EmptyState icon={FileX} title={error.status === 404 || error.status === 422 ? 'This post is not available' : "We couldn't load this post"} className="rounded-(--radius-card) border border-border bg-white" action={<Button to="/app">Back to feed</Button>}>
          {error.status === 404 || error.status === 422 ? 'It may have been deleted, or it is only visible to certain members.' : error.message}
        </EmptyState>
      )}
      {post && <PostCard post={post} onChange={setPost} onDelete={() => navigate('/app', { replace: true })} defaultShowComments />}
    </div>
  );
}
