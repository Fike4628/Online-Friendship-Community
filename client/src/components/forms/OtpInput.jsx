import { useRef } from 'react';
import { cn } from '../../utils/cn';

/**
 * Six single-digit boxes with paste, backspace and arrow-key support.
 * `label` names the group when a page has more than one code input.
 */
export function OtpInput({ value, onChange, length = 6, error, disabled, label }) {
  const refs = useRef([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? '');

  const setAt = (index, char) => {
    const next = digits.slice();
    next[index] = char;
    onChange(next.join('').slice(0, length));
  };

  const handleChange = (i, e) => {
    const raw = e.target.value.replace(/\D/g, '');
    if (!raw) return setAt(i, '');
    if (raw.length > 1) {
      // pasted or autofilled several digits
      const merged = (digits.slice(0, i).join('') + raw).slice(0, length);
      onChange(merged);
      refs.current[Math.min(merged.length, length - 1)]?.focus();
      return;
    }
    setAt(i, raw);
    refs.current[i + 1]?.focus();
  };

  const handleKeyDown = (i, e) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      setAt(i - 1, '');
      refs.current[i - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus();
    else if (e.key === 'ArrowRight' && i < length - 1) refs.current[i + 1]?.focus();
  };

  return (
    <div className="flex justify-center gap-2 sm:gap-3" role="group" aria-label={label ?? 'Verification code'}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => (refs.current[i] = el)}
          value={d}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onFocus={(e) => e.target.select()}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={length}
          disabled={disabled}
          aria-label={label ? `${label}, digit ${i + 1}` : `Digit ${i + 1}`}
          aria-invalid={error ? true : undefined}
          className={cn(
            'h-13 w-11 rounded-xl border bg-surface text-center text-xl font-semibold text-ink sm:h-14 sm:w-12',
            'focus:outline-none focus:ring-4 disabled:opacity-60',
            error ? 'border-danger focus:ring-danger/10' : 'border-border focus:border-primary focus:ring-primary/10',
          )}
        />
      ))}
    </div>
  );
}
