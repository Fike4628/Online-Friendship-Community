import { Field, inputClasses } from './TextField';
import { cn } from '../../utils/cn';

/** Labelled <select>. `options`: [{ value, label }] or strings. */
export function Select({ label, hint, error, options, className, ...props }) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(a11y) => (
        <select {...a11y} {...props} className={cn(inputClasses(error), 'h-11 pr-8')}>
          {options.map((o) => {
            const opt = typeof o === 'string' ? { value: o, label: o } : o;
            return <option key={opt.value} value={opt.value}>{opt.label}</option>;
          })}
        </select>
      )}
    </Field>
  );
}
