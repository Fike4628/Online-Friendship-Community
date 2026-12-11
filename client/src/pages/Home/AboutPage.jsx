import { Compass, Globe2, Target } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { SectionHeading } from '../../components/common/SectionHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { values } from './content';

const objectives = [
  'Help members grow their online visibility and reach',
  'Run fair challenges and competitions',
  'Bring members together on online projects',
  'Share knowledge, skills and career guidance',
  'Build friendships and professional networks',
  'Share jobs, freelance work and business opportunities',
];

export default function AboutPage() {
  useDocumentTitle('About');
  return (
    <>
      <section className="mx-auto max-w-4xl px-4 pb-16 pt-12 text-center sm:px-6 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-wider text-secondary-ink">Our story</p>
        <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">Built for people who want real connection</h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-muted">
          Online Friendship Community started with a simple idea: members should not only talk to each other, but work
          together, help each other reach their goals and create opportunities for personal and professional growth.
        </p>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-4 sm:px-6 md:grid-cols-2 lg:px-8">
        <Card className="p-8">
          <Target className="h-8 w-8 text-primary" aria-hidden="true" />
          <h2 className="mt-4 text-xl font-bold text-ink">Our mission</h2>
          <p className="mt-3 leading-relaxed text-muted">To connect people through genuine friendship, open communication and shared experiences in a safe, respectful online community.</p>
        </Card>
        <Card className="p-8">
          <Compass className="h-8 w-8 text-secondary-ink" aria-hidden="true" />
          <h2 className="mt-4 text-xl font-bold text-ink">Our vision</h2>
          <p className="mt-3 leading-relaxed text-muted">A world where nobody feels alone — where everyone has a community that knows them, welcomes them and helps them grow.</p>
        </Card>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="What we aim for" title="Community objectives" />
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {objectives.map((o, i) => (
            <li key={o} className="flex items-start gap-4 rounded-2xl border border-border bg-white p-5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-sm font-bold text-primary">{i + 1}</span>
              <span className="text-sm text-ink">{o}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="Our values" title="What we stand for" />
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {values.map(({ Icon, title, text }) => (
              <div key={title} className="text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary-soft text-secondary-ink"><Icon className="h-6 w-6" aria-hidden="true" /></span>
                <h3 className="mt-4 font-semibold text-ink">{title}</h3>
                <p className="mt-2 text-sm text-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 rounded-3xl border border-border bg-white p-8 sm:p-12 lg:grid-cols-[1fr_auto]">
          <div>
            <Globe2 className="h-8 w-8 text-primary" aria-hidden="true" />
            <h2 className="mt-4 text-2xl font-bold text-ink">Social impact</h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-muted">
              Beyond friendship, our members organise support campaigns, volunteer together and run social media campaigns for
              causes they care about. Every membership helps keep these programmes running.
            </p>
          </div>
          <Button to="/register" size="lg">Join the community</Button>
        </div>
      </section>
    </>
  );
}
