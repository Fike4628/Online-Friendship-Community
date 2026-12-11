import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AtSign, CheckCircle2, Loader2, Mail, User, XCircle } from 'lucide-react';
import { TextField } from '../../components/forms/TextField';
import { PasswordField } from '../../components/forms/PasswordField';
import { Checkbox } from '../../components/forms/Checkbox';
import { Button } from '../../components/common/Button';
import { Alert } from '../../components/common/Alert';
import { Stepper } from '../../components/common/Stepper';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import { validateRegistration } from '../../utils/validation';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const initial = { fullName: '', username: '', contact: '', password: '', confirmPassword: '', acceptTerms: false };

export default function RegisterPage() {
  useDocumentTitle('Create account');
  const navigate = useNavigate();
  const { register } = useAuth();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [usernameState, setUsernameState] = useState('idle'); // idle | checking | available | taken

  // Debounced username availability check.
  useEffect(() => {
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(values.username)) {
      setUsernameState('idle');
      return;
    }
    setUsernameState('checking');
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const { available } = await authService.checkUsername(values.username);
        if (!cancelled) setUsernameState(available ? 'available' : 'taken');
      } catch {
        if (!cancelled) setUsernameState('idle');
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [values.username]);

  const set = (name) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    const next = { ...values, [name]: value };
    setValues(next);
    if (touched[name]) setErrors(validateRegistration(next));
  };
  const blur = (name) => () => {
    setTouched((t) => ({ ...t, [name]: true }));
    setErrors(validateRegistration(values));
  };
  const show = (name) => (touched[name] ? errors[name] : undefined);

  const usernameError = show('username') || (usernameState === 'taken' ? 'This username is already taken.' : undefined);
  const usernameIcon = {
    checking: <Loader2 className="h-4 w-4 animate-spin text-muted" aria-label="Checking availability" />,
    available: <CheckCircle2 className="h-4 w-4 text-success" aria-label="Username available" />,
    taken: <XCircle className="h-4 w-4 text-danger" aria-label="Username taken" />,
  }[usernameState];

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    const found = validateRegistration(values);
    setErrors(found);
    setTouched(Object.fromEntries(Object.keys(initial).map((k) => [k, true])));
    if (Object.keys(found).length || usernameState === 'taken') return;
    setSubmitting(true);
    try {
      await register(values);
      navigate('/verify', { replace: true });
    } catch (err) {
      if (err.details) setErrors((prev) => ({ ...prev, ...err.details }));
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Stepper current={0} />
      <h1 className="mt-8 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Create your account</h1>
      <p className="mt-2 text-muted">Welcome! It takes less than a minute to get started.</p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="Full name" icon={User} autoComplete="name" placeholder="e.g. Abebe Kebede" value={values.fullName} onChange={set('fullName')} onBlur={blur('fullName')} error={show('fullName')} />
        <TextField
          label="Username"
          icon={AtSign}
          autoComplete="username"
          placeholder="abebe_k"
          value={values.username}
          onChange={set('username')}
          onBlur={blur('username')}
          error={usernameError}
          hint={usernameState === 'available' ? <span className="text-success">Great, this username is available.</span> : 'Letters, numbers and underscores.'}
          trailing={usernameIcon}
        />
        <TextField label="Email or phone number" icon={Mail} autoComplete="email" placeholder="you@example.com or 0911 234 567" value={values.contact} onChange={set('contact')} onBlur={blur('contact')} error={show('contact')} />
        <PasswordField label="Password" autoComplete="new-password" placeholder="At least 8 characters" showStrength value={values.password} onChange={set('password')} onBlur={blur('password')} error={show('password')} />
        <PasswordField label="Confirm password" autoComplete="new-password" placeholder="Re-enter your password" value={values.confirmPassword} onChange={set('confirmPassword')} onBlur={blur('confirmPassword')} error={show('confirmPassword')} />
        <Checkbox
          checked={values.acceptTerms}
          onChange={set('acceptTerms')}
          error={show('acceptTerms')}
          label={<>I agree to the <Link to="/rules" className="font-medium text-primary underline">Rules &amp; conditions</Link>, <Link to="/terms" className="font-medium text-primary hover:underline">Terms of Service</Link> and <Link to="/privacy" className="font-medium text-primary hover:underline">Privacy Policy</Link>.</>}
        />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>Create Account</Button>
      </form>

      <p className="mt-8 text-center text-sm text-muted">
        Already have an account? <Link to="/login" className="font-semibold text-primary hover:underline">Sign in</Link>
      </p>
    </>
  );
}
