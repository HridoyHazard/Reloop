import { useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { TextField } from '../components/Field';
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
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  usePageTitle(isRegister ? 'Create an account' : 'Sign in');

  if (user) return <Navigate to={next} replace />;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');
    setError('');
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
      setError(cause instanceof Error ? cause.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  return (
    <div className="container section section--tight" style={{ maxWidth: '32rem' }}>
      <h1>{isRegister ? 'Create an account' : 'Sign in'}</h1>
      <form onSubmit={onSubmit}>
        {error ? (
          <p className="field__error" role="alert">
            {error}
          </p>
        ) : null}
        {isRegister ? (
          <TextField id="displayName" name="displayName" label="Name" autoComplete="name" minLength={2} maxLength={60} required />
        ) : null}
        <TextField id="email" name="email" type="email" label="Email" autoComplete="email" required />
        <TextField
          id="password"
          name="password"
          type="password"
          label="Password"
          hint={isRegister ? 'At least 12 characters' : undefined}
          autoComplete={isRegister ? 'new-password' : 'current-password'}
          minLength={isRegister ? 12 : undefined}
          required
        />
        {isRegister ? (
          <p>
            <label>
              <input type="checkbox" name="isStudent" defaultChecked /> I am a student
            </label>
          </p>
        ) : null}
        <button type="submit" className="btn btn--primary" disabled={busy}>
          {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <p>
        {isRegister ? 'Already have an account? ' : 'New to ReLoop? '}
        <Link to={`/${isRegister ? 'login' : 'register'}?next=${encodeURIComponent(next)}`}>
          {isRegister ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </div>
  );
}
