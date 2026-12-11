import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Inbox, LifeBuoy, Mail, Send, ShieldCheck } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Accordion } from '../../components/common/Accordion';
import { PageHeader } from '../../components/common/PageHeader';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState, ListSkeleton } from '../../components/common/LoadState';
import { SupportForm, TICKET_CATEGORIES } from '../../components/support/SupportForm';
import { useAuth } from '../../context/AuthContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { support } from '../../services/communityService';
import { faqs } from '../Home/content';
import { timeAgo } from '../../utils/time';

const telegram = import.meta.env.VITE_TELEGRAM_URL;
const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL;

const HELP = [
  { q: 'How do I add friends?', a: 'Open Friends → Suggestions, or search for a member and open their profile, then choose “Add friend”. They will see your request under Friends → Requests.' },
  { q: 'Who can message me?', a: 'Only your friends. You can turn off private messages completely in Settings → Privacy.' },
  { q: 'How do I control who sees my posts and profile?', a: 'Choose the audience when you write a post (everyone, friends or only you). Who can see your profile details is set in Settings → Privacy.' },
  { q: 'How do groups work?', a: 'Anyone can join a public group. Private groups need approval from the group owner or an admin. Only group members can read and write group posts.' },
  { q: 'How do I report something?', a: 'Use the ••• menu on a post, the flag on a profile, group, event or message. Reports are private and reviewed by our moderators.' },
  { q: 'I forgot my password or lost access to my phone or email.', a: 'Send us a message below with the topic “My account”. We will never ask for your password or a verification code.' },
];

const STATUS = { open: ['warning', 'Waiting for reply'], answered: ['success', 'Answered'], closed: ['neutral', 'Closed'] };
const topic = (c) => TICKET_CATEGORIES.find((t) => t.value === c)?.label ?? c;

function MyRequests({ version }) {
  const { token } = useAuth();
  const { status, data, error, reload } = useResource(() => support.myTickets(token), [version]);
  if (status === 'loading') return <ListSkeleton rows={2} />;
  if (status === 'error') return <ErrorState message={error} onRetry={reload} />;
  if (!data.tickets.length) return <EmptyState icon={Inbox} title="No requests yet">Messages you send to support, and our replies, appear here.</EmptyState>;
  return (
    <ul className="space-y-3">
      {data.tickets.map((t) => {
        const [tone, label] = STATUS[t.status];
        return (
          <li key={t.id} className="rounded-2xl border border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-ink">{t.subject}</p>
              <Badge tone={tone}>{label}</Badge>
            </div>
            <p className="text-xs text-muted">{topic(t.category)} · sent {timeAgo(t.createdAt)}</p>
            <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{t.message}</p>
            {t.reply && (
              <div className="mt-3 rounded-xl bg-primary-soft p-3">
                <p className="text-xs font-semibold text-primary">Reply from support · {timeAgo(t.repliedAt)}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{t.reply}</p>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Help & support. `member` adds "My requests"; the public version is at /help and /contact. */
export default function HelpPage({ member = false, contactFirst = false }) {
  useDocumentTitle(contactFirst ? 'Contact us' : 'Help & support');
  const { user } = useAuth();
  const signedIn = Boolean(user);
  // Bumped after sending, so "My requests" shows the new message.
  const [version, setVersion] = useState(0);

  const contact = (
    <Card id="contact" className="scroll-mt-24 rounded-none border-x-0 p-4 sm:rounded-(--radius-card) sm:border-x sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-ink"><Send className="h-5 w-5 text-primary" aria-hidden="true" /> Contact support</h2>
      <p className="mb-4 mt-1 text-sm text-muted">Our team reads every message and usually replies within one working day.</p>
      <SupportForm onSent={() => setVersion((v) => v + 1)} />
      {(telegram || supportEmail) && (
        <div className="mt-5 flex flex-wrap gap-3 border-t border-border pt-4 text-sm">
          {supportEmail && <a href={`mailto:${supportEmail}`} className="inline-flex min-h-10 items-center gap-2 font-medium text-primary hover:underline"><Mail className="h-4 w-4" aria-hidden="true" />{supportEmail}</a>}
          {telegram && <a href={telegram} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 font-medium text-primary hover:underline"><Send className="h-4 w-4" aria-hidden="true" />Telegram</a>}
        </div>
      )}
    </Card>
  );

  return (
    <div className={member ? 'mx-auto max-w-3xl space-y-4' : 'mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6 lg:py-16'}>
      <PageHeader
        className={member ? '' : 'px-0'}
        title={contactFirst ? 'Contact us' : 'Help & support'}
        description={contactFirst ? 'Questions about membership, payments or your account? Send us a message.' : 'Answers to common questions, and a direct line to our support team.'}
      />
      {contactFirst && contact}
      <div className="grid gap-3 px-4 sm:grid-cols-3 sm:px-0">
        <Link to="/rules" className="flex items-center gap-3 rounded-2xl border border-border bg-white p-4 hover:border-primary/40"><BookOpen className="h-5 w-5 text-primary" aria-hidden="true" /><span className="text-sm font-semibold text-ink">Community rules</span></Link>
        <Link to={signedIn ? '/app/settings?tab=privacy' : '/privacy'} className="flex items-center gap-3 rounded-2xl border border-border bg-white p-4 hover:border-primary/40"><ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" /><span className="text-sm font-semibold text-ink">Privacy</span></Link>
        <a href="#contact" className="flex items-center gap-3 rounded-2xl border border-border bg-white p-4 hover:border-primary/40"><LifeBuoy className="h-5 w-5 text-primary" aria-hidden="true" /><span className="text-sm font-semibold text-ink">Contact support</span></a>
      </div>
      <section className="space-y-3 px-4 sm:px-0">
        <h2 className="text-lg font-semibold text-ink">Using the community</h2>
        <Accordion items={HELP} />
      </section>
      <section className="space-y-3 px-4 sm:px-0">
        <h2 className="text-lg font-semibold text-ink">Membership and payment</h2>
        <Accordion items={faqs} />
      </section>
      {!contactFirst && contact}
      {signedIn && (
        <Card className="rounded-none border-x-0 p-4 sm:rounded-(--radius-card) sm:border-x sm:p-6">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-ink"><Inbox className="h-5 w-5 text-primary" aria-hidden="true" /> My requests</h2>
          <MyRequests version={version} />
        </Card>
      )}
    </div>
  );
}
