import { useRef, useState } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { Alert } from '../common/Alert';
import { useAuth } from '../../context/AuthContext';
import { community } from '../../services/communityService';
import { cn } from '../../utils/cn';

export const MAX_PHOTO_MB = 5;
const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * The signed-in member's profile photo with Change / Remove. The photo is uploaded as soon as it is
 * chosen (the server crops it to a square), and the account in AuthContext is updated so every
 * avatar of this member changes at once.
 */
export function ProfilePhotoPicker({ large = false, onChange }) {
  const { token, user, setUser } = useAuth();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  async function run(action) {
    setBusy(true);
    setError('');
    try {
      const { user: updated } = await action();
      setUser(updated);
      onChange?.(updated);
    } catch (err) {
      setError(err.details?.photo ?? err.message);
    } finally {
      setBusy(false);
      setProgress(0);
    }
  }

  function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // choosing the same file again still triggers a change
    if (!file) return;
    if (!ACCEPT.includes(file.type)) return setError('Choose a JPG, PNG or WebP image.');
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) return setError(`The photo must be smaller than ${MAX_PHOTO_MB} MB.`);
    run(() => community.uploadAvatar(token, file, setProgress));
  }

  const size = large ? 'h-32 w-32 text-3xl' : 'h-20 w-20 text-xl';
  return (
    <div className={cn(large ? 'flex flex-col items-center text-center' : 'flex flex-wrap items-center gap-4')}>
      <div className={cn('relative shrink-0', size)}>
        <Avatar name={user?.fullName} src={user?.avatarUrl} size="xl" className={cn(size, large && 'ring-4 ring-primary-soft')} />
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-white" role="status">
            <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
            <span className="sr-only">Uploading photo {Math.round(progress * 100)}%</span>
          </span>
        )}
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          className="absolute -bottom-1 -right-1 flex h-11 w-11 items-center justify-center rounded-full bg-primary text-white shadow-lg ring-2 ring-white hover:bg-primary-dark disabled:opacity-60"
          aria-label={user?.avatarUrl ? 'Change profile photo' : 'Add profile photo'}
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className={cn(large ? 'mt-4' : 'min-w-0')}>
        <div className={cn('flex flex-wrap gap-2', large && 'justify-center')}>
          <button type="button" onClick={() => input.current?.click()} disabled={busy} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-primary hover:bg-primary-soft disabled:opacity-60">
            {user?.avatarUrl ? 'Change photo' : 'Upload photo'}
          </button>
          {user?.avatarUrl && (
            <button type="button" onClick={() => run(() => community.removeAvatar(token))} disabled={busy} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-danger hover:bg-danger-soft disabled:opacity-60">
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
            </button>
          )}
        </div>
        <p className="mt-1 px-3 text-xs text-muted">JPG, PNG or WebP, up to {MAX_PHOTO_MB} MB. Everyone in the community can see it.</p>
      </div>
      <input ref={input} type="file" accept={ACCEPT.join(',')} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={pick} />
      {error && <Alert tone="danger" className={cn('text-left', large ? 'mt-4 w-full' : 'basis-full')}>{error}</Alert>}
    </div>
  );
}
