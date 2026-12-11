import { Link } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { LAST_UPDATED, legalPages } from '../../content/legal';

const others = [
  ['terms', 'Terms of Service'],
  ['privacy', 'Privacy Policy'],
  ['refund-policy', 'Refund Policy'],
  ['rules', 'Community Rules'],
];

/** Terms of Service, Privacy Policy and Refund Policy (text in content/legal.js). */
export default function LegalPage({ doc }) {
  const { title, intro, sections } = legalPages[doc];
  useDocumentTitle(title);
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
      <header className="border-b border-border pb-6">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary-soft text-primary"><FileText className="h-5 w-5" aria-hidden="true" /></span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-ink sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated {LAST_UPDATED}</p>
        <p className="mt-4 leading-relaxed text-ink/90">{intro}</p>
      </header>

      <nav aria-label="On this page" className="mt-6 rounded-xl bg-slate-50 p-4 text-sm">
        <p className="font-semibold text-ink">On this page</p>
        <ol className="mt-2 grid gap-1 sm:grid-cols-2">
          {sections.map((s, i) => (
            <li key={s.heading}><a href={`#s${i + 1}`} className="inline-block py-1 text-primary hover:underline">{i + 1}. {s.heading}</a></li>
          ))}
        </ol>
      </nav>

      {sections.map((s, i) => (
        <section key={s.heading} id={`s${i + 1}`} className="mt-8 scroll-mt-24">
          <h2 className="text-xl font-semibold text-ink">{i + 1}. {s.heading}</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-ink/90 marker:text-primary">
            {s.body.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </section>
      ))}

      <footer className="mt-12 border-t border-border pt-6 text-sm text-muted">
        <p>Questions? <Link to="/contact" className="font-semibold text-primary hover:underline">Contact us through Help &amp; support</Link>.</p>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
          {others.filter(([path]) => path !== doc).map(([path, label]) => (
            <Link key={path} to={`/${path}`} className="inline-block py-1 font-medium text-primary hover:underline">{label}</Link>
          ))}
        </p>
      </footer>
    </article>
  );
}
