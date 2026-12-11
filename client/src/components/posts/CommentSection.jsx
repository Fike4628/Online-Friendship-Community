import { useCallback, useEffect, useState } from 'react';
import { Loader2, Send, Trash2 } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { Alert } from '../common/Alert';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { postService } from '../../services/postService';
import { timeAgo } from '../../utils/time';
import { MAX_COMMENT_LENGTH } from './constants';

export function CommentSection({ postId, onCountChange }) {
  const { token, user } = useAuth();
  const toast = useToast();
  const [comments, setComments] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loadingMore, setLoadingMore] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (after) => {
      const res = await postService.comments(token, postId, { cursor: after, limit: 10 });
      setComments((c) => (after ? [...c, ...res.comments] : res.comments));
      setCursor(res.nextCursor);
    },
    [token, postId],
  );

  useEffect(() => {
    load(null)
      .then(() => setStatus('ready'))
      .catch(() => setStatus('error'));
  }, [load]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      await load(cursor);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingMore(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    setSendError('');
    try {
      const { comment } = await postService.addComment(token, postId, body);
      setComments((c) => [...c, comment]);
      setText('');
      onCountChange(1);
    } catch (err) {
      setSendError(err.details?.body ?? err.message);
    } finally {
      setSending(false);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await postService.removeComment(token, toDelete.id);
      setComments((c) => c.filter((x) => x.id !== toDelete.id));
      onCountChange(-1);
      toast.success('Comment deleted.');
      setToDelete(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="border-t border-border px-4 pb-4 pt-3 sm:px-5">
      {status === 'loading' && (
        <p className="flex items-center gap-2 py-2 text-sm text-muted" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading comments…
        </p>
      )}
      {status === 'error' && (
        <Alert tone="danger">
          Comments could not be loaded.{' '}
          <button className="font-semibold underline" onClick={() => { setStatus('loading'); load(null).then(() => setStatus('ready')).catch(() => setStatus('error')); }}>
            Try again
          </button>
        </Alert>
      )}
      {status === 'ready' && comments.length === 0 && <p className="py-1 text-sm text-muted">No comments yet. Start the conversation.</p>}

      <ul className="space-y-3">
        {comments.map((c) => (
          <li key={c.id} className="group flex gap-2.5">
            <Avatar name={c.author.fullName} src={c.author.avatarUrl} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="inline-block max-w-full rounded-2xl bg-slate-100 px-3.5 py-2">
                <p className="text-sm font-semibold text-ink">{c.author.fullName}</p>
                <p className="whitespace-pre-wrap break-words text-sm text-ink">{c.body}</p>
              </div>
              <div className="mt-1 flex items-center gap-3 px-2 text-xs text-muted">
                <time dateTime={c.createdAt}>{timeAgo(c.createdAt)}</time>
                {c.canDelete && (
                  <button onClick={() => setToDelete(c)} className="inline-flex items-center gap-1 font-medium hover:text-danger" aria-label={`Delete comment by ${c.author.fullName}`}>
                    <Trash2 className="h-3 w-3" aria-hidden="true" /> Delete
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {cursor && (
        <button onClick={loadMore} disabled={loadingMore} className="mt-3 text-sm font-semibold text-primary hover:underline disabled:opacity-60">
          {loadingMore ? 'Loading…' : 'View more comments'}
        </button>
      )}

      <form onSubmit={submit} className="mt-3 flex items-start gap-2.5">
        <Avatar name={user.fullName} src={user.avatarUrl} size="sm" />
        <div className="flex-1">
          <div className="flex items-end gap-2 rounded-2xl border border-border bg-white px-3 py-1.5 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10">
            <label className="sr-only" htmlFor={`comment-${postId}`}>Write a comment</label>
            <textarea
              id={`comment-${postId}`}
              rows={1}
              value={text}
              maxLength={MAX_COMMENT_LENGTH}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) submit(e);
              }}
              placeholder="Write a comment…"
              className="max-h-32 min-h-8 flex-1 resize-none bg-transparent py-1 text-sm text-ink placeholder:text-slate-400 focus:outline-none"
            />
            <button type="submit" disabled={!text.trim() || sending} className="rounded-full p-1.5 text-primary hover:bg-primary-soft disabled:text-slate-300" aria-label="Post comment">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </div>
          {sendError && <p className="mt-1 px-2 text-xs font-medium text-danger">{sendError}</p>}
        </div>
      </form>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete comment?"
        message="This comment will be removed from the post."
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
        loading={deleting}
      />
    </div>
  );
}
