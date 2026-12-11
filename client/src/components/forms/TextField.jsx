import { useId } from 'react';
import { cn } from '../../utils/cn';

export const inputClasses = (error) =>
  cn(
    'block w-full rounded-xl border bg-surface px-3.5 text-sm text-ink placeholder:text-slate-400 transition-colors',
    'focus:outline-none focus:ring-4',
    error ? 'border-danger focus:border-danger focus:ring-danger/10' : 'border-border focus:border-primary focus:ring-primary/10',
  );

/** Label + control + hint/error wiring with accessible ids (spec 12). */
export function Field({ label, hint, error, id, children, className, labelAction }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={fieldId} className="text-sm font-medium text-ink">
          {label}
        </label>
        {labelAction}
      </div>
      {children({ id: fieldId, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      {error ? (
        <p id={`${fieldId}-error`} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <div id={`${fieldId}-hint`} className="mt-1.5 text-xs text-muted">
            {hint}
          </div>
        )
      )}
    </div>
  );
}

export function TextField({ label, hint, error, icon: Icon, className, labelAction, trailing, ...inputProps }) {
  return (
    <Field label={label} hint={hint} error={error} className={className} labelAction={labelAction}>
      {(a11y) => (
        <div className="relative">
          {Icon && <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />}
          <input {...a11y} {...inputProps} className={cn(inputClasses(error), 'h-11', Icon && 'pl-10', trailing && 'pr-10')} />
          {trailing && <div className="absolute right-3 top-1/2 -translate-y-1/2">{trailing}</div>}
        </div>
      )}
    </Field>
  );
}

export function TextArea({ label, hint, error, className, ...props }) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(a11y) => <textarea {...a11y} {...props} className={cn(inputClasses(error), 'min-h-28 resize-y py-3')} />}
    </Field>
  );
}
