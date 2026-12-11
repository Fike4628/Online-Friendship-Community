import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Globe, Lock, PartyPopper, UserPlus, Users, Check } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Avatar } from '../../components/common/Avatar';
import { Alert } from '../../components/common/Alert';
import { TextArea } from '../../components/forms/TextField';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import { cn } from '../../utils/cn';
import { INTERESTS } from '../../utils/interests';
import { ProfilePhotoPicker } from '../../components/profile/ProfilePhotoPicker';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const STEPS = ['Welcome', 'Photo', 'Bio', 'Interests', 'Privacy', 'People', 'Done'];
const PRIVACY = [
  { id: 'community', label: 'Community', text: 'All members can see your profile and public posts.', Icon: Globe },
  { id: 'friends', label: 'Friends only', text: 'Only your friends can see your profile details and posts.', Icon: Users },
  { id: 'private', label: 'Only me', text: 'Your profile shows just your name and photo.', Icon: Lock },
];
const SUGGESTED = [
  { name: 'Liya Mengistu', mutual: 8, tag: 'Photography' },
  { name: 'Natnael Assefa', mutual: 5, tag: 'Technology' },
  { name: 'Rahel Girma', mutual: 3, tag: 'Reading' },
  { name: 'Biniam Tadesse', mutual: 2, tag: 'Sports' },
];

export default function OnboardingPage() {
  useDocumentTitle('Welcome');
  const navigate = useNavigate();
  const { token, user, setUser } = useAuth();
  const [step, setStep] = useState(0);
  const [bio, setBio] = useState('');
  const [interests, setInterests] = useState([]);
  const [privacy, setPrivacy] = useState('friends');
  const [requested, setRequested] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');


  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));
  const back = () => setStep((s) => Math.max(s - 1, 0));
  const firstName = user?.fullName.split(' ')[0];


  const toggle = (setList, item) => setList((list) => (list.includes(item) ? list.filter((i) => i !== item) : [...list, item]));

  async function finish() {
    setSaving(true);
    setError('');
    try {
      // The photo was already uploaded in step 2 (ProfilePhotoPicker).
      const { user: updated } = await authService.completeOnboarding(token, {
        bio: bio.trim(), interests, privacy, hasPhoto: Boolean(user?.avatarUrl),
      });
      setUser(updated);
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  const optional = step >= 1 && step <= 5;

  return (
    <>
      <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((s, i) => (
          <span key={s} className={cn('h-1.5 flex-1 rounded-full transition-colors', i <= step ? 'bg-primary' : 'bg-border')} />
        ))}
      </div>
      <p className="mt-3 text-xs font-medium text-muted">Step {step + 1} of {STEPS.length} · {STEPS[step]}</p>

      <Card className="mt-6 p-6 sm:p-10">
        {step === 0 && (
          <div className="text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-secondary"><PartyPopper className="h-8 w-8" aria-hidden="true" /></span>
            <h1 className="mt-5 text-2xl font-bold text-ink sm:text-3xl">Welcome, {firstName}! 🎉</h1>
            <p className="mx-auto mt-3 max-w-sm text-muted">Your membership is active. Let's take a minute to set up your profile so people can get to know you.</p>
          </div>
        )}

        {step === 1 && (
          <div className="text-center">
            <h1 className="text-2xl font-bold text-ink">Add a profile photo</h1>
            <p className="mt-2 text-muted">A friendly photo helps people recognise you.</p>
            <div className="mt-8">
              <ProfilePhotoPicker large />
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h1 className="text-2xl font-bold text-ink">Tell us about yourself</h1>
            <p className="mt-2 text-muted">A short bio helps others start a conversation.</p>
            <TextArea
              className="mt-6"
              label="Biography"
              placeholder="e.g. Teacher from Addis who loves hiking, books and good coffee."
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              hint={`${bio.length}/160`}
            />
          </div>
        )}

        {step === 3 && (
          <div>
            <h1 className="text-2xl font-bold text-ink">What are you into?</h1>
            <p className="mt-2 text-muted">Pick a few interests — we'll use them to suggest friends and groups.</p>
            <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Interests">
              {INTERESTS.map((i) => {
                const on = interests.includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(setInterests, i)}
                    className={cn('inline-flex items-center gap-1 rounded-full border px-4 py-2 text-sm font-medium transition-colors', on ? 'border-primary bg-primary text-white' : 'border-border bg-white text-ink hover:border-primary/40')}
                  >
                    {on && <Check className="h-3.5 w-3.5" aria-hidden="true" />}{i}
                  </button>
                );
              })}
            </div>
            <p className="mt-4 text-xs text-muted">{interests.length} selected</p>
          </div>
        )}

        {step === 4 && (
          <fieldset>
            <legend className="text-2xl font-bold text-ink">Choose your privacy</legend>
            <p className="mt-2 text-muted">Who can see your profile? You can change this anytime in Settings.</p>
            <div className="mt-6 space-y-3">
              {PRIVACY.map(({ id, label, text, Icon }) => (
                <label key={id} className={cn('flex cursor-pointer items-start gap-4 rounded-xl border p-4 transition-colors', privacy === id ? 'border-primary ring-4 ring-primary/10' : 'border-border hover:border-primary/40')}>
                  <input type="radio" name="privacy" className="mt-1 h-4 w-4 accent-primary" checked={privacy === id} onChange={() => setPrivacy(id)} />
                  <Icon className={cn('mt-0.5 h-5 w-5', privacy === id ? 'text-primary' : 'text-muted')} aria-hidden="true" />
                  <span><span className="block text-sm font-semibold text-ink">{label}</span><span className="block text-sm text-muted">{text}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {step === 5 && (
          <div>
            <h1 className="text-2xl font-bold text-ink">People you may know</h1>
            <p className="mt-2 text-muted">Send a few friend requests to get your feed going.</p>
            <ul className="mt-6 divide-y divide-border">
              {SUGGESTED.map((p) => {
                const sent = requested.includes(p.name);
                return (
                  <li key={p.name} className="flex items-center gap-3 py-3">
                    <Avatar name={p.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{p.name}</p>
                      <p className="text-xs text-muted">{p.mutual} mutual friends · {p.tag}</p>
                    </div>
                    <Button size="sm" variant={sent ? 'outline' : 'primary'} onClick={() => toggle(setRequested, p.name)} aria-pressed={sent}>
                      {sent ? 'Requested' : <><UserPlus className="h-4 w-4" aria-hidden="true" /> Add</>}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {step === 6 && (
          <div className="text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-success-soft text-success"><Check className="h-8 w-8" aria-hidden="true" /></span>
            <h1 className="mt-5 text-2xl font-bold text-ink">You're all set!</h1>
            <p className="mx-auto mt-2 max-w-sm text-muted">Your profile is ready. Jump in, say hello and start building your community.</p>
            {error && <Alert tone="danger" className="mt-6 text-left">{error}</Alert>}
          </div>
        )}

        <div className="mt-10 flex items-center gap-3">
          {step > 0 && (
            <Button variant="ghost" onClick={back} disabled={saving}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back</Button>
          )}
          <div className="ml-auto flex items-center gap-2">
            {optional && <Button variant="ghost" onClick={next}>Skip</Button>}
            {step < STEPS.length - 1 ? (
              <Button onClick={next}>{step === 0 ? "Let's go" : 'Continue'} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button>
            ) : (
              <Button onClick={finish} loading={saving} size="lg">Enter the community</Button>
            )}
          </div>
        </div>
      </Card>
    </>
  );
}
