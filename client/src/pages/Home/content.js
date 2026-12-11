import {
  BadgeCheck, BookOpen, Briefcase, CalendarHeart, CreditCard, HandHeart, Handshake, Heart, Megaphone,
  Sparkles, Trophy, UserPlus, Users,
} from 'lucide-react';

/** The four highlights in the landing hero. */
export const highlights = [
  { Icon: Heart, title: 'Social boost' },
  { Icon: Trophy, title: 'Win challenges' },
  { Icon: Briefcase, title: 'Work together' },
  { Icon: BookOpen, title: 'Learn skills' },
];

/** Main activities and services, from the project description (section 2). */
export const services = [
  {
    Icon: Megaphone,
    title: 'Social media support',
    text: 'Members promote each other on Facebook, Telegram, TikTok, YouTube, Instagram and more, to grow genuine reach and engagement.',
    points: ['Like and share posts', 'Write meaningful comments', 'Follow member accounts', 'Watch and engage with videos', "Promote members' businesses and achievements"],
  },
  {
    Icon: Trophy,
    title: 'Challenges & competitions',
    text: 'The admin announces a challenge, members get the rules, take part, and the platform tracks results and winners.',
    points: ['Engagement challenges', 'Creativity and video contests', 'Educational and skill competitions', 'Business promotion challenges'],
  },
  {
    Icon: Briefcase,
    title: 'Online work & teamwork',
    text: 'Find members with the same interests, form teams and complete projects together.',
    points: ['Web and mobile development', 'Graphic design and video editing', 'Content creation and digital marketing', 'Research and education projects'],
  },
  {
    Icon: BookOpen,
    title: 'Learning & skill sharing',
    text: 'Learn from one another through shared materials, tutorials and experience.',
    points: ['Tutorials and training', 'Technology discussions', 'Language learning', 'Career guidance'],
  },
  {
    Icon: Users,
    title: 'Friendship & networking',
    text: 'Build meaningful personal and professional relationships.',
    points: ['Member profiles', 'Private messaging', 'Interest-based groups', 'Member introductions'],
  },
  {
    Icon: Handshake,
    title: 'Opportunities & business',
    text: "Share opportunities and support each other's professional growth.",
    points: ['Jobs and freelance work', 'Business advertisements', 'Partnerships and startup ideas', 'Online work opportunities'],
  },
];

/** Recognition and reward system (section 2.7). */
export const rewards = {
  earn: ['Completing assigned activities', 'Taking part in challenges', 'Helping other members', 'Collaborating on projects', 'Sharing useful knowledge', 'Following community guidelines'],
  show: ['Top active members', 'Weekly and monthly rankings', 'Challenge winners', 'Achievements and participation badges'],
};

/** Rules and regulations (section 4). */
export const rules = [
  { title: 'Respect', text: 'Every member must respect other members.' },
  { title: 'No fraud', text: 'Scamming, cheating and dishonest activities are strictly prohibited.' },
  { title: 'Active participation', text: 'Take part in assigned activities according to your availability and the rules.' },
  { title: 'No fake engagement', text: 'No fake accounts, bots or artificial engagement.' },
  { title: 'Privacy', text: "Never share another member's private information without permission." },
  { title: 'No harassment', text: 'Insults, discrimination, bullying and threatening behaviour are prohibited.' },
  { title: 'Challenge rules', text: 'Follow the specific rules of every competition.' },
  { title: 'Account responsibility', text: 'You are responsible for your account and everything done with it.' },
  { title: 'No misleading promotions', text: 'Do not promote scams, illegal products or misleading opportunities.' },
  { title: 'Disciplinary action', text: 'Breaking the rules can lead to a warning, temporary suspension or permanent removal.' },
];

export const penalties = [
  { step: '1st', label: 'Warning' },
  { step: '2nd', label: 'Suspension' },
  { step: '3rd', label: 'Removal' },
];

export const steps = [
  { Icon: UserPlus, title: 'Register', text: 'Create your account in under a minute.' },
  { Icon: CreditCard, title: 'Pay 100 ETB', text: 'A single, one-time membership fee.' },
  { Icon: BadgeCheck, title: 'Activate', text: 'Your membership starts once payment is confirmed.' },
  { Icon: Sparkles, title: 'Grow together', text: 'Support members, join challenges and work on projects.' },
];

export const faqs = [
  { q: 'How much does membership cost?', a: 'Membership is a one-time payment of 100 ETB. There is no monthly or yearly subscription.' },
  { q: 'Why is there a membership fee?', a: 'The small fee keeps the community free of spam and fake accounts, and covers the cost of running and moderating the platform.' },
  { q: 'What do members do together?', a: 'Members support each other on social media, take part in challenges and competitions, work on online projects together, share skills and share job and business opportunities.' },
  { q: 'When is my membership activated?', a: 'As soon as your payment is confirmed by the payment provider, usually within a few moments.' },
  { q: 'Is the engagement real?', a: 'Yes. Bots, fake accounts and bought engagement are against the rules. Members follow each platform’s and each challenge’s rules.' },
  { q: 'What if my payment fails?', a: 'You are not charged for a failed payment. You can retry right away or contact support from the payment status screen.' },
];

export const values = [
  { Icon: HandHeart, title: 'Mutual support', text: 'Support goes both ways: everyone gives and receives fairly.' },
  { Icon: BadgeCheck, title: 'Trust & safety', text: 'Clear rules, real engagement and active moderation keep the space safe.' },
  { Icon: CalendarHeart, title: 'Friendship', text: 'Real relationships that grow into teams and networks.' },
  { Icon: Sparkles, title: 'Growth', text: 'We help each other learn, earn and achieve our goals.' },
];
