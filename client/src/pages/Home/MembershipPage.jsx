import { BadgeCheck, CalendarX, RefreshCcw } from 'lucide-react';
import { MembershipCard } from '../../components/common/MembershipCard';
import { Accordion } from '../../components/common/Accordion';
import { SectionHeading } from '../../components/common/SectionHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const paymentFaqs = [
  { q: 'Is this a monthly subscription?', a: 'No. Membership is a single payment of 100 ETB. You will never be charged again for membership.' },
  { q: 'Which payment methods can I use?', a: 'You can pay with the local mobile money and bank options offered by our payment provider. The available methods are shown on the payment screen.' },
  { q: 'How long does activation take?', a: 'Usually a few moments. Occasionally the provider needs extra time to confirm, in which case your payment shows as pending and we notify you once it is confirmed.' },
  { q: 'What happens if my payment fails?', a: 'You are not charged for a failed payment. You can retry straight away, or contact support with your transaction reference.' },
  { q: 'Can I get a refund?', a: 'Refund requests are handled according to our refund policy. Contact support with your transaction reference and we will review your request.' },
  { q: 'Is my payment information safe?', a: 'Payments are processed by a licensed payment provider. We never see or store your card details, PINs or mobile money credentials.' },
];

const points = [
  { Icon: CalendarX, title: 'No recurring charges', text: 'Pay once — no monthly or yearly renewals.' },
  { Icon: BadgeCheck, title: 'Instant activation', text: 'Your account is activated as soon as payment is confirmed.' },
  { Icon: RefreshCcw, title: 'Fair refund policy', text: 'Clear, documented process if something goes wrong.' },
];

export default function MembershipPage() {
  useDocumentTitle('Membership');
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
      <SectionHeading eyebrow="Membership" title="Simple, one-time pricing" description="One membership. One payment. Every feature of the community, for as long as you are a member." />
      <div className="mt-14"><MembershipCard /></div>
      <ul className="mx-auto mt-14 grid max-w-4xl gap-6 sm:grid-cols-3">
        {points.map(({ Icon, title, text }) => (
          <li key={title} className="text-center">
            <Icon className="mx-auto h-6 w-6 text-primary" aria-hidden="true" />
            <p className="mt-3 font-semibold text-ink">{title}</p>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </li>
        ))}
      </ul>
      <div className="mx-auto mt-20 max-w-3xl">
        <h2 className="text-center text-2xl font-bold text-ink">Payment questions</h2>
        <div className="mt-8"><Accordion items={paymentFaqs} /></div>
      </div>
    </div>
  );
}
