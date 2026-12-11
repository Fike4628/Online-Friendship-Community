import { Link } from 'react-router-dom';
import { Mail, MessageSquareText, Send } from 'lucide-react';
import { Logo } from '../common/Logo';

const columns = [
  { title: 'Community', links: [['About us', '/about'], ['Community', '/community'], ['Membership', '/membership']] },
  { title: 'Support', links: [['Help center', '/help'], ['Contact', '/contact'], ['Rules & conditions', '/rules']] },
  { title: 'Legal', links: [['Terms of service', '/terms'], ['Privacy policy', '/privacy'], ['Refund policy', '/refund-policy']] },
];

// Only real destinations are shown: set these in client/.env to add the icons.
const telegram = import.meta.env.VITE_TELEGRAM_URL;
const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL;
const contactLinks = [
  telegram && { href: telegram, label: 'Telegram', Icon: Send, external: true },
  supportEmail && { href: `mailto:${supportEmail}`, label: `Email ${supportEmail}`, Icon: Mail },
].filter(Boolean);

const iconClass = 'flex h-10 w-10 items-center justify-center rounded-xl border border-border text-muted transition-colors hover:border-primary/40 hover:text-primary';

export function Footer() {
  return (
    <footer className="border-t border-border bg-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:px-6 sm:py-14 md:grid-cols-[2fr_3fr] lg:px-8">
        <div className="max-w-sm">
          {/* min-h-11: the logo link is a comfortable tap target on phones too. */}
          <Logo className="min-h-11" />
          <p className="mt-4 text-sm leading-relaxed text-muted">
            An online friendship network where members support each other, work together and grow together.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {contactLinks.map(({ href, label, Icon, external }) => (
              <a key={label} href={href} aria-label={label} title={label} className={iconClass} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </a>
            ))}
            <Link to="/contact" aria-label="Contact us" title="Contact us" className={iconClass}>
              <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
          {columns.map((col) => (
            <div key={col.title} className="min-w-0">
              <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-ink">{col.title}</h3>
              <ul className="mt-3 space-y-1">
                {col.links.map(([label, to]) => (
                  <li key={to}>
                    {/* At least 40px tall so every link is easy to tap. */}
                    <Link to={to} className="inline-flex min-h-10 items-center break-words py-1 text-sm text-muted hover:text-primary sm:min-h-0 sm:py-1.5">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-border px-5 py-6 text-center text-xs leading-relaxed text-muted">
        © {new Date().getFullYear()} Online Friendship Community. All rights reserved.
      </div>
    </footer>
  );
}
