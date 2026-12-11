import { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { TextField } from './TextField';
import { passwordStrength } from '../../utils/validation';
import { cn } from '../../utils/cn';

const barColors = ['bg-danger', 'bg-danger', 'bg-warning', 'bg-success', 'bg-success'];

/** Password input with visibility toggle and optional strength meter. */
export function PasswordField({ showStrength, value, hint, ...props }) {
  const [visible, setVisible] = useState(false);
  const strength = passwordStrength(value);
  const meter = showStrength && value && (
    <div className="flex items-center gap-2" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn('h-1 flex-1 rounded-full', i < strength.score ? barColors[strength.score] : 'bg-border')} />
        ))}
      </div>
      <span className="w-16 text-right">{strength.label}</span>
    </div>
  );
  return (
    <TextField
      {...props}
      value={value}
      type={visible ? 'text' : 'password'}
      icon={Lock}
      hint={meter || hint}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="rounded-md p-1 text-slate-400 hover:text-ink"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
    />
  );
}
