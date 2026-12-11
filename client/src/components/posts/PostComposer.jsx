import { useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { Card } from '../common/Card';
import { Avatar } from '../common/Avatar';
import { PostEditorModal } from './PostEditorModal';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { postService } from '../../services/postService';

/** "What's happening?" box at the top of the feed. Opens the editor. */
export function PostComposer({ onCreated }) {
  const { token, user } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);

  async function create(values, onProgress) {
    const { post } = await postService.create(token, values, onProgress);
    onCreated(post);
    toast.success('Your post is live.');
  }

  return (
    <Card className="rounded-none border-x-0 p-4 sm:rounded-(--radius-card) sm:border-x sm:p-5">
      <div className="flex items-center gap-3">
        <Avatar name={user.fullName} src={user.avatarUrl} />
        <button
          onClick={() => setOpen(true)}
          className="h-11 flex-1 rounded-full bg-slate-100 px-4 text-left text-sm text-muted transition-colors hover:bg-slate-200/70"
        >
          What's happening, {user.fullName.split(' ')[0]}?
        </button>
      </div>
      <div className="mt-3 flex border-t border-border pt-2">
        <button onClick={() => setOpen(true)} className="flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold text-muted hover:bg-slate-100">
          <ImagePlus className="h-5 w-5 text-success" aria-hidden="true" /> Photo
        </button>
      </div>
      <PostEditorModal open={open} onClose={() => setOpen(false)} onSubmit={create} />
    </Card>
  );
}
