import { Outlet } from 'react-router-dom';
import { Heart, MessageCircle, Users } from 'lucide-react';
import { Logo } from '../components/common/Logo';
import { Avatar } from '../components/common/Avatar';

const highlights = [
  { Icon: Users, text: 'Members support each other on social media' },
  { Icon: MessageCircle, text: 'Challenges, teamwork and skill sharing' },
  { Icon: Heart, text: 'One-time 100 ETB membership — no subscriptions' },
];

/** Split layout for sign-in and sign-up: brand panel on desktop, form only on mobile. */
export function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-primary p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary-light blur-3xl" aria-hidden="true" />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-secondary/15 blur-3xl" aria-hidden="true" />
        <Logo light className="relative" />
        <div className="relative my-auto max-w-md">
          <h2 className="text-5xl font-bold leading-[1.05] tracking-tight">Grow together.<br /><span className="text-secondary">Succeed together.</span></h2>
          <ul className="mt-8 space-y-4">
            {highlights.map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-white/85">
                <span className="rounded-xl bg-primary-light p-2.5 text-secondary"><Icon className="h-4 w-4" /></span>
                {text}
              </li>
            ))}
          </ul>
          <figure className="mt-12 rounded-2xl bg-primary-light p-5">
            <blockquote className="text-sm leading-relaxed text-white/90">
              “I moved to a new city knowing nobody. Through the community's events I found a group of friends I now see every week.”
            </blockquote>
            <figcaption className="mt-4 flex items-center gap-3">
              <Avatar name="Hanna Tesfaye" size="sm" ring />
              <div className="text-sm"><p className="font-semibold">Hanna T.</p><p className="text-white/60">Member since 2025</p></div>
            </figcaption>
          </figure>
        </div>
      </aside>
      <main className="flex flex-col px-4 py-8 sm:px-8">
        <Logo className="lg:hidden" />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
