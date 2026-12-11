import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Flag, Loader2, MessageCircle, MessageSquarePlus, Send } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Avatar } from '../../components/common/Avatar';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Alert } from '../../components/common/Alert';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { ReportDialog } from '../../components/common/ReportDialog';
import { useAuth } from '../../context/AuthContext';
import { useCounters } from '../../context/CountersContext';
import { useToast } from '../../context/ToastContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { community } from '../../services/communityService';
import { timeAgo } from '../../utils/time';
import { formatDateTime } from '../../utils/format';
import { cn } from '../../utils/cn';

const LIST_POLL_MS = 15_000;
const THREAD_POLL_MS = 4_000;

function usePolling(fn, ms, active = true) {
  const saved = useRef(fn);
  saved.current = fn;
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => document.visibilityState === 'visible' && saved.current(), ms);
    return () => clearInterval(t);
  }, [ms, active]);
}

function NewMessageDialog({ open, onClose }) {
  const { token } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { status, data, error, reload } = useResource(() => (open ? community.friends(token) : Promise.resolve(null)), [open]);
  const [opening, setOpening] = useState('');

  async function start(friend) {
    setOpening(friend.id);
    try {
      const { conversation } = await community.openConversation(token, friend.id);
      onClose();
      navigate(`/app/messages/${conversation.id}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setOpening('');
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="New message">
      <p className="mb-3 text-sm text-muted">You can message your friends.</p>
      {status === 'loading' && <ListSkeleton rows={2} />}
      {status === 'error' && <ErrorState message={error} onRetry={reload} />}
      {status === 'ready' && data && data.friends.length === 0 && (
        <EmptyState title="No friends yet" action={<Button size="sm" to="/app/friends" onClick={onClose}>Find friends</Button>}>Add friends first, then you can message them.</EmptyState>
      )}
      {status === 'ready' && data?.friends.length > 0 && (
        <ul className="space-y-1">
          {data.friends.map((f) => (
            <li key={f.id}>
              <button onClick={() => start(f)} disabled={Boolean(opening)} className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left hover:bg-slate-50 disabled:opacity-60">
                <Avatar name={f.fullName} src={f.avatarUrl} size="sm" />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-ink">{f.fullName}</span><span className="block truncate text-xs text-muted">@{f.username}</span></span>
                {opening === f.id && <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function ConversationList({ activeId, conversations, status, error, reload, onNew }) {
  return (
    <Card className={cn('flex min-h-0 flex-col rounded-none border-x-0 sm:rounded-(--radius-card) sm:border-x', activeId && 'hidden md:flex')}>
      <div className="flex items-center justify-between border-b border-border p-4">
        <h1 className="text-xl font-bold text-ink">Messages</h1>
        <Button size="sm" onClick={onNew}><MessageSquarePlus className="h-4 w-4" aria-hidden="true" /> New</Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {status === 'loading' && <ListSkeleton className="p-3" rows={4} />}
        {status === 'error' && <ErrorState className="p-4" message={error} onRetry={reload} />}
        {status === 'ready' && conversations.length === 0 && (
          <EmptyState icon={MessageCircle} title="No messages yet">Start a private conversation with one of your friends.</EmptyState>
        )}
        <ul>
          {conversations.map((c) => (
            <li key={c.id}>
              <Link
                to={`/app/messages/${c.id}`}
                aria-current={c.id === activeId ? 'page' : undefined}
                className={cn('flex items-center gap-3 border-b border-border px-4 py-3 hover:bg-slate-50', c.id === activeId && 'bg-primary-soft hover:bg-primary-soft')}
              >
                <Avatar name={c.member.fullName} src={c.member.avatarUrl} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={cn('truncate text-sm text-ink', c.unread ? 'font-bold' : 'font-semibold')}>{c.member.fullName}</span>
                    {c.lastMessage && <span className="shrink-0 text-xs text-muted">{timeAgo(c.lastMessage.createdAt)}</span>}
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className={cn('truncate text-sm', c.unread ? 'font-semibold text-ink' : 'text-muted')}>
                      {c.lastMessage ? `${c.lastMessage.mine ? 'You: ' : ''}${c.lastMessage.body}` : 'No messages yet'}
                    </span>
                    {c.unread > 0 && <span className="shrink-0 rounded-full bg-secondary px-1.5 text-xs font-bold text-primary">{c.unread}<span className="sr-only"> unread</span></span>}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function Thread({ id, onActivity }) {
  const { token } = useAuth();
  const toast = useToast();
  const { refresh } = useCounters();
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]); // oldest first
  const [olderCursor, setOlderCursor] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [reportId, setReportId] = useState(null);
  const bottom = useRef(null);
  const stickToBottom = useRef(true);
  useDocumentTitle(conversation ? `Messages · ${conversation.member.fullName}` : 'Messages');

  const markRead = useCallback(async () => {
    await community.markConversationRead(token, id).catch(() => {});
    refresh();
    onActivity();
  }, [id, token, refresh, onActivity]);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const [{ conversation: c }, page] = await Promise.all([community.conversation(token, id), community.messages(token, id)]);
      setConversation(c);
      setMessages([...page.messages].reverse());
      setOlderCursor(page.nextCursor);
      setStatus('ready');
      stickToBottom.current = true;
      if (c.unread) markRead();
    } catch (err) {
      setError(err.message);
      setStatus('error');
    }
  }, [id, token, markRead]);

  useEffect(() => {
    load();
  }, [load]);

  // New messages: fetch the latest page and merge.
  usePolling(async () => {
    try {
      const page = await community.messages(token, id);
      const latest = [...page.messages].reverse();
      let added = false;
      setMessages((list) => {
        const seen = new Set(list.map((m) => m.id));
        const fresh = latest.filter((m) => !seen.has(m.id));
        if (!fresh.length) return list;
        added = fresh.some((m) => !m.mine);
        return [...list, ...fresh];
      });
      if (added) markRead();
    } catch {
      /* keep the thread; the next poll retries */
    }
  }, THREAD_POLL_MS, status === 'ready');

  useEffect(() => {
    if (stickToBottom.current) bottom.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  async function older() {
    setLoadingOlder(true);
    stickToBottom.current = false;
    try {
      const page = await community.messages(token, id, olderCursor);
      setMessages((list) => [...[...page.messages].reverse(), ...list]);
      setOlderCursor(page.nextCursor);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingOlder(false);
    }
  }

  async function send(e) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      const { message } = await community.sendMessage(token, id, body);
      stickToBottom.current = true;
      setMessages((list) => (list.some((m) => m.id === message.id) ? list : [...list, message]));
      setText('');
      onActivity();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  }

  if (status === 'loading') return <Card className="flex items-center justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Loading conversation" /></Card>;
  if (status === 'error') return <Card className="p-4"><ErrorState title="We couldn't open this conversation" message={error} onRetry={load} /></Card>;

  return (
    <Card className="flex min-h-0 flex-col rounded-none border-x-0 sm:rounded-(--radius-card) sm:border-x">
      <div className="flex items-center gap-3 border-b border-border p-3 sm:p-4">
        <Link to="/app/messages" className="rounded-full p-2 text-muted hover:bg-slate-100 md:hidden" aria-label="Back to conversations"><ArrowLeft className="h-5 w-5" /></Link>
        <Link to={`/app/members/${conversation.member.username}`} className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar name={conversation.member.fullName} src={conversation.member.avatarUrl} size="sm" />
          <span className="min-w-0"><span className="block truncate font-semibold text-ink hover:underline">{conversation.member.fullName}</span><span className="block truncate text-xs text-muted">@{conversation.member.username}</span></span>
        </Link>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-background/60 p-3 sm:p-4" aria-live="polite">
        {olderCursor && (
          <div className="text-center"><Button size="sm" variant="ghost" loading={loadingOlder} onClick={older}>Load earlier messages</Button></div>
        )}
        {messages.length === 0 && <p className="py-10 text-center text-sm text-muted">Say hello to {conversation.member.fullName.split(' ')[0]} 👋</p>}
        {messages.map((m) => (
          <div key={m.id} className={cn('group flex items-end gap-1', m.mine ? 'justify-end' : 'justify-start')}>
            {!m.mine && (
              <button onClick={() => setReportId(m.id)} className="order-2 rounded p-1 text-slate-300 opacity-0 hover:text-danger focus:opacity-100 group-hover:opacity-100" aria-label="Report this message">
                <Flag className="h-3.5 w-3.5" />
              </button>
            )}
            <div className={cn('max-w-[80%] rounded-2xl px-3.5 py-2 text-sm', m.mine ? 'rounded-br-md bg-primary text-white' : 'rounded-bl-md bg-white text-ink ring-1 ring-border')}>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className={cn('mt-0.5 text-[11px]', m.mine ? 'text-white/70' : 'text-muted')} title={formatDateTime(m.createdAt)}>
                {timeAgo(m.createdAt)}{m.mine && m.readAt && ' · Seen'}
              </p>
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>
      {conversation.canSend ? (
        <form onSubmit={send} className="flex items-end gap-2 border-t border-border p-3">
          <label className="sr-only" htmlFor="message-input">Message</label>
          <textarea
            id="message-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send(e);
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder="Write a message…"
            className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-border bg-white px-4 py-2.5 text-sm focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
          />
          <Button type="submit" size="icon" loading={sending} disabled={!text.trim()} aria-label="Send message">{!sending && <Send className="h-4 w-4" />}</Button>
        </form>
      ) : (
        <div className="border-t border-border p-3"><Alert tone="info">You're no longer friends, so you can read this conversation but not send new messages.</Alert></div>
      )}
      <ReportDialog open={Boolean(reportId)} onClose={() => setReportId(null)} targetType="message" targetId={reportId} what="this message" />
    </Card>
  );
}

/** Private messages between friends: conversation list and thread (/app/messages/:conversationId). */
export default function MessagesPage() {
  useDocumentTitle('Messages');
  const { conversationId } = useParams();
  const { token } = useAuth();
  const [composing, setComposing] = useState(false);
  const { status, data, error, reload } = useResource(() => community.conversations(token), [token]);
  usePolling(() => reload({ quiet: true }), LIST_POLL_MS);
  const activity = useCallback(() => reload({ quiet: true }), [reload]);

  return (
    <div className="grid h-[calc(100dvh-8.5rem)] gap-4 md:h-[calc(100dvh-7rem)] md:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)]">
      <ConversationList activeId={conversationId} conversations={data?.conversations ?? []} status={status} error={error} reload={reload} onNew={() => setComposing(true)} />
      {conversationId ? (
        <Thread key={conversationId} id={conversationId} onActivity={activity} />
      ) : (
        <Card className="hidden items-center justify-center md:flex">
          <EmptyState icon={MessageCircle} title="Your messages" action={<Button onClick={() => setComposing(true)}><MessageSquarePlus className="h-4 w-4" aria-hidden="true" /> New message</Button>}>
            Choose a conversation or start a new one with a friend.
          </EmptyState>
        </Card>
      )}
      <NewMessageDialog open={composing} onClose={() => setComposing(false)} />
    </div>
  );
}
