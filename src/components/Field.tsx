import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { CircleAlert } from 'lucide-react';

interface FieldShellProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  className?: string;
}

function buildDescribedBy(id: string, hint?: string, error?: string): string | undefined {
  const ids = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

function FieldLabel({
  id,
  label,
  optional,
}: {
  id: string;
  label: string;
  optional?: boolean;
}) {
  return (
    <label htmlFor={id} className="field__label">
      <span>{label}</span>
      {optional ? <span className="field__optional">Optional</span> : null}
    </label>
  );
}

function FieldMessages({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  return (
    <>
      {hint ? (
        <p id={`${id}-hint`} className="field__hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="field__error">
          <CircleAlert size={16} aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </>
  );
}

type TextFieldProps = FieldShellProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'id'>;

export function TextField({
  id,
  label,
  error,
  hint,
  optional,
  className,
  ...inputProps
}: TextFieldProps) {
  return (
    <div className={`field${error ? ' field--error' : ''}${className ? ` ${className}` : ''}`}>
      <FieldLabel id={id} label={label} optional={optional} />
      <FieldMessages id={id} hint={hint} error={error} />
      <input
        id={id}
        className="input"
        aria-invalid={error ? true : undefined}
        aria-describedby={buildDescribedBy(id, hint, error)}
        {...inputProps}
      />
    </div>
  );
}

type SelectFieldProps = FieldShellProps &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> & { children: ReactNode };

export function SelectField({
  id,
  label,
  error,
  hint,
  optional,
  className,
  children,
  ...selectProps
}: SelectFieldProps) {
  return (
    <div className={`field${error ? ' field--error' : ''}${className ? ` ${className}` : ''}`}>
      <FieldLabel id={id} label={label} optional={optional} />
      <FieldMessages id={id} hint={hint} error={error} />
      <div className="select-wrap">
        <select
          id={id}
          className="select"
          aria-invalid={error ? true : undefined}
          aria-describedby={buildDescribedBy(id, hint, error)}
          {...selectProps}
        >
          {children}
        </select>
        <span className="select-wrap__chevron" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </div>
    </div>
  );
}

type TextAreaFieldProps = FieldShellProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'>;

export function TextAreaField({
  id,
  label,
  error,
  hint,
  optional,
  className,
  ...textareaProps
}: TextAreaFieldProps) {
  return (
    <div className={`field${error ? ' field--error' : ''}${className ? ` ${className}` : ''}`}>
      <FieldLabel id={id} label={label} optional={optional} />
      <FieldMessages id={id} hint={hint} error={error} />
      <textarea
        id={id}
        className="input textarea"
        aria-invalid={error ? true : undefined}
        aria-describedby={buildDescribedBy(id, hint, error)}
        {...textareaProps}
      />
    </div>
  );
}
