import { Link } from 'react-router-dom';
import { ArrowRight, Check, Medal, ShieldCheck, Star } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { SectionHeading } from '../../components/common/SectionHeading';
import { MembershipCard } from '../../components/common/MembershipCard';
import { Accordion } from '../../components/common/Accordion';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { formatMoney, MEMBERSHIP_FEE } from '../../utils/format';
import { faqs, highlights, penalties, rewards, rules as defaultRules, services, steps } from './content';
import { useCommunityRules } from '../../hooks/useCommunityRules';

export default function LandingPage() {
  // The preview shows the rules as administrators keep them; the built-in copy is shown until they load.
  const liveRules = useCommunityRules();
  useDocumentTitle();
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-primary text-white">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-primary-light blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 pb-16 pt-12 lg:grid-cols-[1.1fr_1fr] lg:px-8 lg:pb-24 lg:pt-20">
          <div>
            <h1 className="text-4xl font-bold leading-[1.1] tracking-tight sm:text-6xl">
              Grow together.<br />
              <span className="text-secondary">Succeed together.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/80">
              An online friendship network where members support each other on social media, in challenges and in online work.
            </p>
            <ul className="mt-8 grid max-w-xl grid-cols-2 gap-3">
              {highlights.map(({ Icon, title }) => (
                <li key={title} className="rounded-2xl bg-primary-light p-5">
                  <Icon className="h-7 w-7 text-secondary" aria-hidden="true" />
                  <p className="mt-3 font-semibold">{title}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="mx-auto w-full max-w-md lg:ml-auto">
            <div className="flex items-center justify-between gap-3 rounded-3xl bg-background p-6 text-ink sm:p-7">
              <div>
                <p className="text-sm text-muted">One-time membership</p>
                <p className="mt-1 whitespace-nowrap font-display text-4xl font-bold tracking-tight sm:text-5xl">{MEMBERSHIP_FEE} ETB</p>
              </div>
              <span className="shrink-0 rounded-full bg-primary-soft px-4 py-2 text-sm font-semibold text-primary">Lifetime access</span>
            </div>
            <Button to="/register" variant="accent" size="lg" className="mt-5 h-14 w-full text-lg">
              Join now — Pay {MEMBERSHIP_FEE} ETB
            </Button>
            <p className="mt-4 text-center text-white/80">
              Already a member?{' '}
              <Link to="/login" className="font-semibold text-secondary underline underline-offset-4 hover:text-white">Log in</Link>
            </p>
            <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-white/60">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Pay once · no subscription · activated after confirmed payment
            </p>
          </div>
        </div>
      </section>

      {/* What we do together */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <SectionHeading
          eyebrow="What we do together"
          title="More than a social network"
          description="Members don't just talk — they work together, help each other reach goals and create opportunities for personal and professional growth."
        />
        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {services.map(({ Icon, title, text, points }, i) => (
            <Card key={title} className="flex flex-col p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-soft text-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <span className="font-display text-sm font-bold text-muted">0{i + 1}</span>
              </div>
              <h3 className="mt-5 text-lg font-bold text-ink">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
              <ul className="mt-4 space-y-2">
                {points.map((p) => (
                  <li key={p} className="flex items-start gap-2 text-sm text-ink">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />{p}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </section>

      {/* Points and recognition */}
      <section className="px-4 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-10 rounded-3xl bg-primary p-8 text-white sm:p-12 lg:grid-cols-2">
          <div>
            <Medal className="h-9 w-9 text-secondary" aria-hidden="true" />
            <h2 className="mt-4 text-3xl font-bold tracking-tight">Support is recognised</h2>
            <p className="mt-3 max-w-md text-white/75">Earn points for taking part and helping others. The most active members are celebrated every week and month.</p>
            <ul className="mt-6 flex flex-wrap gap-2">
              {rewards.show.map((s) => (
                <li key={s} className="rounded-full bg-primary-light px-3 py-1.5 text-sm">{s}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-primary-light p-6">
            <p className="text-sm font-semibold text-secondary">Earn points for</p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {rewards.earn.map((e) => (
                <li key={e} className="flex items-start gap-2 text-sm">
                  <Star className="mt-0.5 h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />{e}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="How it works" title="Join in four simple steps" />
          <ol className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(({ Icon, title, text }, i) => (
              <li key={title} className="rounded-(--radius-card) border border-border bg-white p-6">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft font-display text-lg font-bold text-primary">{i + 1}</span>
                <h3 className="mt-5 flex items-center gap-2 font-bold text-ink"><Icon className="h-4 w-4 text-muted" aria-hidden="true" />{title}</h3>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Rules preview */}
      <section className="bg-white py-20 lg:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.3fr] lg:px-8">
          <div>
            <SectionHeading center={false} eyebrow="Rules & conditions" title="Fair for everyone" description="Our community works because everyone gives and receives support fairly." />
            <div className="mt-8 rounded-2xl bg-primary p-5 text-white">
              <p className="font-semibold text-secondary">If rules are broken</p>
              <ol className="mt-3 grid grid-cols-3 gap-2 text-center">
                {penalties.map((p) => (
                  <li key={p.step} className="rounded-xl bg-primary-light px-2 py-2.5 text-sm"><span className="block">{p.step}</span><span className="font-bold">{p.label}</span></li>
                ))}
              </ol>
            </div>
            <Button to="/rules" variant="outline" className="mt-6">Read all rules <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button>
          </div>
          <ol className="grid gap-3 sm:grid-cols-2">
            {(liveRules.status === 'ready' ? liveRules.rules : defaultRules).slice(0, 6).map((r, i) => (
              <li key={`${i}-${r.title}`} className="flex gap-4 rounded-2xl border border-border bg-background/60 p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft font-display font-bold text-primary">{i + 1}</span>
                <span><span className="block font-semibold text-ink">{r.title}</span><span className="text-sm text-muted">{r.text}</span></span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Pricing */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <SectionHeading center={false} eyebrow="Membership" title="One payment. Lifetime access." description={`No monthly fees and no hidden costs. A single ${formatMoney(MEMBERSHIP_FEE)} payment makes you an official member with access to every community activity and service.`} />
          <MembershipCard />
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-4 pb-20 sm:px-6 lg:pb-28">
        <SectionHeading eyebrow="FAQ" title="Frequently asked questions" />
        <div className="mt-12"><Accordion items={faqs} /></div>
      </section>

      {/* CTA band */}
      <section className="px-4 pb-20 sm:px-6 lg:px-8">
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-primary px-6 py-14 text-center text-white sm:px-12">
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-primary-light blur-2xl" aria-hidden="true" />
          <h2 className="relative text-3xl font-bold tracking-tight sm:text-4xl">Grow together. <span className="text-secondary">Succeed together.</span></h2>
          <p className="relative mx-auto mt-4 max-w-xl text-white/75">Join a network of members who support each other's goals.</p>
          <Button to="/register" variant="accent" size="lg" className="relative mt-8">Join now — Pay {MEMBERSHIP_FEE} ETB</Button>
        </div>
      </section>
    </>
  );
}
