import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, BookmarkCheck, Flag, MessageCircle, MoreHorizontal, Pencil, Share2, Trash2, UsersRound } from 'lucide-react';
import { Card } from '../common/Card';
import { Avatar } from '../common/Avatar';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { ReportDialog } from '../common/ReportDialog';
import { PostMedia } from './PostMedia';
import { ReactionButton } from './ReactionButton';
import { CommentSection } from './CommentSection';
import { PostEditorModal } from './PostEditorModal';
import { REACTIONS, audienceOf } from './constants';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { postService } from '../../services/postService';
import { community } from '../../services/communityService';
import { timeAgo } from '../../utils/time';
import { formatDateTime } from '../../utils/format';

/** One feed post. `onChange(post)` / `onDelete(id)` keep the parent list in sync. */
export function PostCard({ post, onChange, onDelete, onSavedChange, defaultShowComments = false }) {
  const { token } = useAuth();
  const toast = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reacting, setReacting] = useState(false);
  const [showComments, setShowComments] = useState(defaultShowComments);
  const [reporting, setReporting] = useState(false);
  const menu = useRef(null);
  // The latest version of the post, for responses that arrive after other changes (e.g. a new comment).
  const latest = useRef(post);
  latest.current = post;
  const audience = audienceOf(post.visibility);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e) => !menu.current?.contains(e.target) && setMenuOpen(false);
    const esc = (e) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [menuOpen]);

  async function react(type) {
    // Optimistic update, rolled back if the server refuses.
    const previous = post;
    const counts = { ...post.reactionCounts };
    if (post.myReaction) counts[post.myReaction] -= 1;
    if (type) counts[type] += 1;
    onChange({ ...post, myReaction: type, reactionCounts: counts, totalReactions: Object.values(counts).reduce((a, b) => a + b, 0) });
    setReacting(true);
    try {
      const res = await postService.react(token, post.id, type);
      onChange({ ...latest.current, ...res });
    } catch (err) {
      onChange({ ...latest.current, myReaction: previous.myReaction, reactionCounts: previous.reactionCounts, totalReactions: previous.totalReactions });
      toast.error(err.message);
    } finally {
      setReacting(false);
    }
  }

  async function saveEdit({ body, visibility }) {
    const { post: updated } = await postService.update(token, post.id, { body, visibility });
    onChange(updated);
    toast.success('Post updated.');
  }

  async function remove() {
    setDeleting(true);
    try {
      await postService.remove(token, post.id);
      setConfirming(false);
      onDelete(post.id);
      toast.success('Post deleted.');
    } catch (err) {
      toast.error(err.message);
      setDeleting(false);
    }
  }

  async function toggleSave() {
    setMenuOpen(false);
    const saved = !post.saved;
    onChange({ ...post, saved });
    try {
      await (saved ? community.save(token, post.id) : community.unsave(token, post.id));
      toast.success(saved ? 'Saved. Find it under Saved posts.' : 'Removed from saved posts.');
      onSavedChange?.(post.id, saved);
    } catch (err) {
      onChange({ ...post, saved: !saved });
      toast.error(err.message);
    }
  }

  async function share() {
    const url = `${window.location.origin}/app/posts/${post.id}`;
    try {
      if (navigator.share) await navigator.share({ title: `Post by ${post.author.fullName}`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success('Link copied. Only members who can see this post can open it.');
      }
    } catch (err) {
      if (err.name !== 'AbortError') toast.error("Couldn't share this post.");
    }
  }

  const topReactions = REACTIONS.filter((r) => post.reactionCounts[r.type] > 0)
    .sort((a, b) => post.reactionCounts[b.type] - post.reactionCounts[a.type])
    .slice(0, 3);

  return (
    <Card as="article" className="rounded-none border-x-0 sm:rounded-(--radius-card) sm:border-x" aria-labelledby={`post-${post.id}-author`}>
      <header className="flex items-start gap-3 px-4 pt-4 sm:px-5">
        <Avatar name={post.author.fullName} src={post.author.avatarUrl} />
        <div className="min-w-0 flex-1">
          <p id={`post-${post.id}-author`} className="truncate text-sm font-semibold text-ink">
            <Link to={`/app/members/${post.author.username}`} className="hover:underline">{post.author.fullName}</Link>
            {post.group && (
              <>
                <span className="mx-1 font-normal text-muted" aria-hidden="true">›</span>
                <Link to={`/app/groups/${post.group.id}`} className="font-medium text-primary hover:underline">
                  <UsersRound className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />{post.group.name}
                </Link>
              </>
            )}
          </p>
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <Link to={`/app/posts/${post.id}`} className="hover:underline">
              <time dateTime={post.createdAt} title={formatDateTime(post.createdAt)}>{timeAgo(post.createdAt)}</time>
            </Link>
            {post.editedAt && <span title={`Edited ${formatDateTime(post.editedAt)}`}>· Edited</span>}
            <span aria-hidden="true">·</span>
            {post.group ? <span>Group members</span> : <audience.Icon className="h-3.5 w-3.5" aria-label={`Visible to: ${audience.label}`} />}
          </p>
        </div>
        <div ref={menu} className="relative">
            <button onClick={() => setMenuOpen((o) => !o)} className="rounded-full p-2 text-muted hover:bg-slate-100 hover:text-ink" aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Post options">
              <MoreHorizontal className="h-5 w-5" />
            </button>
            {menuOpen && (
              <div role="menu" className="absolute right-0 top-10 z-20 w-48 overflow-hidden rounded-xl border border-border bg-white py-1 shadow-lg">
                <button role="menuitem" onClick={toggleSave} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-ink hover:bg-slate-50">
                  {post.saved ? <BookmarkCheck className="h-4 w-4 text-primary" aria-hidden="true" /> : <Bookmark className="h-4 w-4 text-muted" aria-hidden="true" />}
                  {post.saved ? 'Unsave post' : 'Save post'}
                </button>
                {!post.isOwner && (
                  <button role="menuitem" onClick={() => { setMenuOpen(false); setReporting(true); }} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-ink hover:bg-slate-50">
                    <Flag className="h-4 w-4 text-muted" aria-hidden="true" /> Report post
                  </button>
                )}
                {post.isOwner && <button role="menuitem" onClick={() => { setMenuOpen(false); setEditing(true); }} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-ink hover:bg-slate-50">
                  <Pencil className="h-4 w-4 text-muted" aria-hidden="true" /> Edit post
                </button>}
                {post.isOwner && <button role="menuitem" onClick={() => { setMenuOpen(false); setConfirming(true); }} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-danger hover:bg-danger-soft">
                  <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete post
                </button>}
              </div>
            )}
        </div>
      </header>

      {post.body && <p className="whitespace-pre-wrap break-words px-4 pt-3 text-[15px] leading-relaxed text-ink sm:px-5">{post.body}</p>}
      {post.media.length > 0 && <div className="mt-3"><PostMedia media={post.media} authorName={post.author.fullName} /></div>}

      {(post.totalReactions > 0 || post.commentCount > 0) && (
        <div className="flex items-center justify-between px-4 pt-3 text-sm text-muted sm:px-5">
          <span className="flex items-center gap-1.5">
            {post.totalReactions > 0 && (
              <>
                <span aria-hidden="true">{topReactions.map((r) => r.emoji).join('')}</span>
                <span>{post.totalReactions} {post.totalReactions === 1 ? 'reaction' : 'reactions'}</span>
              </>
            )}
          </span>
          {post.commentCount > 0 && (
            <button onClick={() => setShowComments((s) => !s)} className="hover:underline">
              {post.commentCount} {post.commentCount === 1 ? 'comment' : 'comments'}
            </button>
          )}
        </div>
      )}

      <div className="mx-4 mt-2 flex gap-1 border-t border-border py-1 sm:mx-5">
        <ReactionButton myReaction={post.myReaction} onReact={react} disabled={reacting} />
        <button onClick={() => setShowComments((s) => !s)} aria-expanded={showComments} className="flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold text-muted hover:bg-slate-100">
          <MessageCircle className="h-[18px] w-[18px]" aria-hidden="true" /> Comment
        </button>
        <button onClick={share} className="flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold text-muted hover:bg-slate-100">
          <Share2 className="h-[18px] w-[18px]" aria-hidden="true" /> Share
        </button>
      </div>

      {showComments && <CommentSection postId={post.id} onCountChange={(d) => onChange({ ...post, commentCount: post.commentCount + d })} />}

      <PostEditorModal open={editing} onClose={() => setEditing(false)} onSubmit={saveEdit} post={post} groupName={post.group?.name} />
      <ReportDialog open={reporting} onClose={() => setReporting(false)} targetType="post" targetId={post.id} what="this post" />
      <ConfirmDialog
        open={confirming}
        title="Delete post?"
        message="This post will be removed from the feed. This can't be undone."
        onConfirm={remove}
        onCancel={() => setConfirming(false)}
        loading={deleting}
      />
    </Card>
  );
}
