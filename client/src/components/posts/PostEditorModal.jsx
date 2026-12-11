import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Info, X } from 'lucide-react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Avatar } from '../common/Avatar';
import { Alert } from '../common/Alert';
import { useAuth } from '../../context/AuthContext';
import { ACCEPTED_IMAGE_TYPES, AUDIENCES, MAX_IMAGES, MAX_IMAGE_MB, MAX_POST_LENGTH, audienceOf } from './constants';
import { cn } from '../../utils/cn';

/**
 * Create a post (text + up to 4 images) or edit one (text + audience).
 * `onSubmit({ body, visibility, images }, onProgress)` must return a promise.
 */
export function PostEditorModal({ open, onClose, onSubmit, post, groupName }) {
  const editing = Boolean(post);
  const { user } = useAuth();
  const fileInput = useRef(null);
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [images, setImages] = useState([]); // { file, url }
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [progress, setProgress] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Preview URLs are released when an image is removed, the editor reopens, or it unmounts.
  const imagesRef = useRef(images);
  imagesRef.current = images;
  useEffect(() => () => imagesRef.current.forEach((i) => URL.revokeObjectURL(i.url)), []);

  // Reset whenever the dialog opens.
  useEffect(() => {
    if (!open) return;
    setBody(post?.body ?? '');
    setVisibility(post?.visibility ?? 'public');
    imagesRef.current.forEach((i) => URL.revokeObjectURL(i.url));
    setImages([]);
    setError('');
    setFieldErrors({});
    setProgress(null);
    setSubmitting(false);
  }, [open, post]);

  function addFiles(list) {
    setError('');
    const files = [...list];
    const problems = [];
    const accepted = [];
    for (const file of files) {
      if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) problems.push(`${file.name}: only JPG, PNG or WebP images.`);
      else if (file.size > MAX_IMAGE_MB * 1024 * 1024) problems.push(`${file.name}: larger than ${MAX_IMAGE_MB} MB.`);
      else accepted.push(file);
    }
    const room = MAX_IMAGES - images.length;
    if (accepted.length > room) problems.push(`You can attach up to ${MAX_IMAGES} images.`);
    const added = accepted.slice(0, Math.max(room, 0)).map((file) => ({ file, url: URL.createObjectURL(file) }));
    setImages((prev) => [...prev, ...added]);
    if (problems.length) setError(problems.join(' '));
  }

  function removeImage(index) {
    setImages((prev) => {
      URL.revokeObjectURL(prev[index].url);
      return prev.filter((_, i) => i !== index);
    });
  }

  const trimmed = body.trim();
  const hasMedia = images.length > 0 || (editing && post.media.length > 0);
  const unchanged = editing && trimmed === post.body && visibility === post.visibility;
  const canSubmit = (trimmed || hasMedia) && body.length <= MAX_POST_LENGTH && !submitting && !unchanged;

  async function submit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError('');
    setFieldErrors({});
    try {
      await onSubmit({ body: trimmed, visibility, images: images.map((i) => i.file) }, (p) => setProgress(p));
      onClose();
    } catch (err) {
      setError(err.message);
      setFieldErrors(err.details ?? {});
      setSubmitting(false);
      setProgress(null);
    }
  }

  const remaining = MAX_POST_LENGTH - body.length;
  const audience = audienceOf(visibility);

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      dismissible={!submitting}
      title={editing ? 'Edit post' : 'Create post'}
      footer={
        <form onSubmit={submit} className="space-y-3">
          {progress !== null && images.length > 0 && (
            <div role="progressbar" aria-label="Upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
              <div className="mb-1 flex justify-between text-xs text-muted">
                <span>{progress < 1 ? 'Uploading photos…' : 'Processing…'}</span>
                <span>{Math.round(progress * 100)}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
            </div>
          )}
          <div className="flex items-center gap-2">
            {!editing && (
              <>
                <input ref={fileInput} type="file" accept={ACCEPTED_IMAGE_TYPES.join(',')} multiple className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} tabIndex={-1} aria-hidden="true" />
                <Button type="button" variant="ghost" size="sm" onClick={() => fileInput.current?.click()} disabled={submitting || images.length >= MAX_IMAGES}>
                  <ImagePlus className="h-5 w-5 text-success" aria-hidden="true" /> Photo
                </Button>
              </>
            )}
            <span className={cn('ml-auto text-xs', remaining < 0 ? 'font-semibold text-danger' : remaining < 200 ? 'text-warning' : 'text-muted')} aria-live="polite">
              {remaining < 500 && `${remaining} left`}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button type="submit" size="sm" loading={submitting} disabled={!canSubmit}>{editing ? 'Save' : 'Post'}</Button>
          </div>
        </form>
      }
    >
      <div className="flex items-center gap-3">
        <Avatar name={user.fullName} src={user.avatarUrl} />
        <div>
          <p className="text-sm font-semibold text-ink">{user.fullName}</p>
          {groupName ? (
            <p className="mt-0.5 text-xs font-medium text-primary">Posting in {groupName}</p>
          ) : (
            <label className="relative mt-0.5 inline-flex items-center gap-1.5 rounded-md bg-slate-100 py-0.5 pl-2 pr-1 text-xs font-medium text-ink">
              <audience.Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">Who can see this post</span>
              <select value={visibility} onChange={(e) => setVisibility(e.target.value)} disabled={submitting} className="cursor-pointer appearance-none bg-transparent pr-1 focus:outline-none">
                {AUDIENCES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-xs text-muted">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {groupName ? 'Only members of this group can see it.' : audience.detail}
      </p>

      <label htmlFor="post-body" className="sr-only">Post text</label>
      <textarea
        id="post-body"
        data-autofocus
        value={body}
        onChange={(e) => setBody(e.target.value)}
        disabled={submitting}
        placeholder={`What's on your mind, ${user.fullName.split(' ')[0]}?`}
        aria-invalid={fieldErrors.body ? true : undefined}
        className="mt-3 min-h-32 w-full resize-none text-base text-ink placeholder:text-slate-400 focus:outline-none sm:text-lg"
      />
      {fieldErrors.body && <p className="text-xs font-medium text-danger">{fieldErrors.body}</p>}

      {images.length > 0 && (
        <ul className="mt-2 grid grid-cols-2 gap-2">
          {images.map((img, i) => (
            <li key={img.url} className="relative overflow-hidden rounded-xl border border-border">
              <img src={img.url} alt={`Selected photo ${i + 1}`} className="aspect-square w-full object-cover" />
              {!submitting && (
                <button type="button" onClick={() => removeImage(i)} className="absolute right-1.5 top-1.5 rounded-full bg-ink/70 p-1 text-white hover:bg-ink" aria-label={`Remove photo ${i + 1}`}>
                  <X className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {editing && post.media.length > 0 && (
        <p className="mt-2 text-xs text-muted">Photos can't be changed after posting. To change them, delete the post and share it again.</p>
      )}
      {error && <Alert tone="danger" className="mt-3">{error}</Alert>}
    </Modal>
  );
}
