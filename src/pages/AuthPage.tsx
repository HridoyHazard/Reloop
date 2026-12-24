import { useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { CircleAlert } from 'lucide-react';
import { TextField } from '../components/Field';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { usePageTitle } from '../lib/usePageTitle';

/** Only same-site paths are allowed, to avoid open redirects. */
function safeNext(value: string | null): string {
  return value && /^\/(?![/\\])/.test(value) ? value : '/account';
}

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register';
  const { user, signIn, register } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [message, setMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  usePageTitle(`${isRegister ? 'Create an account' : 'Sign in'} — ReLoop Tech`);

  if (user) return <Navigate to={next} replace />;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');
    setMessage('');
    setFieldErrors({});
    setBusy(true);
    try {
      if (isRegister) {
        await register({
          displayName: String(data.get('displayName') ?? '').trim(),
          email,
          password,
          isStudent: data.get('isStudent') === 'on',
        });
      } else {
        await signIn(email, password);
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.details.length > 0) {
        const mapped: Record<string, string> = {};
        for (const detail of cause.details) mapped[detail.field] ??= detail.message;
        setFieldErrors(mapped);
        setMessage('Check the details marked below and try again.');
      } else {
        setMessage(cause instanceof Error ? cause.message : 'Something went wrong. Please try again.');
      }
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>{isRegister ? 'Create an account' : 'Sign in'}</h1>
        <p className="auth-card__lede">
          {isRegister
            ? 'Trade in old parts, buy used parts and sell your own.'
            : 'Manage your exchanges, listings and orders.'}
        </p>
        <form onSubmit={onSubmit} noValidate>
          {message ? (
            <div className="mp-notice mp-notice--danger" role="alert">
              <CircleAlert size={18} aria-hidden="true" />
              <span>{message}</span>
            </div>
          ) : null}
          {isRegister ? (
            <TextField
              id="displayName"
              name="displayName"
              label="Name"
              autoComplete="name"
              maxLength={60}
              error={fieldErrors.displayName}
              required
            />
          ) : null}
          <TextField
            id="email"
            name="email"
            type="email"
            label="Email"
            autoComplete="email"
            error={fieldErrors.email}
            required
          />
          <TextField
            id="password"
            name="password"
            type="password"
            label="Password"
            hint={isRegister ? 'At least 12 characters' : undefined}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            error={fieldErrors.password}
            required
          />
          {isRegister ? (
            <label className="mp-check">
              <input type="checkbox" name="isStudent" />
              <span>I am a student (15% discount; .ac.uk emails are verified instantly)</span>
            </label>
          ) : null}
          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
            {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <p className="auth-card__footer">
          {isRegister ? 'Already have an account? ' : 'New to ReLoop? '}
          <Link to={`/${isRegister ? 'login' : 'register'}?next=${encodeURIComponent(next)}`}>
            {isRegister ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </div>
    </div>
  );
}
