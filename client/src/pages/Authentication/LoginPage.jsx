import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { TextField } from '../../components/forms/TextField';
import { PasswordField } from '../../components/forms/PasswordField';
import { Checkbox } from '../../components/forms/Checkbox';
import { Button } from '../../components/common/Button';
import { Alert } from '../../components/common/Alert';
import { useAuth, homeRouteFor } from '../../context/AuthContext';
import { validateLogin } from '../../utils/validation';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function LoginPage() {
  useDocumentTitle('Sign in');
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [values, setValues] = useState({ contact: '', password: '', remember: true });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    const found = validateLogin(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSubmitting(true);
    try {
      const user = await login(values);
      // Active members go back to the page they wanted; everyone else continues their sign-up step.
      const from = location.state?.from;
      const home = homeRouteFor(user);
      navigate(home === '/app' && from?.startsWith('/app') ? from : home, { replace: true });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Welcome back</h1>
      <p className="mt-2 text-muted">Sign in to continue to your community.</p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
        {location.state?.expired && <Alert tone="warning">Your session expired. Please sign in again.</Alert>}
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="Email or phone number" icon={Mail} autoComplete="username" placeholder="you@example.com" value={values.contact} onChange={set('contact')} error={errors.contact} />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          placeholder="Your password"
          value={values.password}
          onChange={set('password')}
          error={errors.password}
          labelAction={<Link to="/forgot-password" className="text-xs font-semibold text-primary hover:underline">Forgot password?</Link>}
        />
        <Checkbox label="Remember me on this device" checked={values.remember} onChange={set('remember')} />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>Sign In</Button>
      </form>

      <div className="my-8 flex items-center gap-4 text-xs text-muted">
        <span className="h-px flex-1 bg-border" /> New here? <span className="h-px flex-1 bg-border" />
      </div>
      <Button to="/register" variant="outline" size="lg" className="w-full">Create Account</Button>
    </>
  );
}
