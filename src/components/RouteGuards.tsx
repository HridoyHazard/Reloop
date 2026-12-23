import { Navigate, useLocation } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useAuth } from '../lib/auth';

function LoadingPanel() {
  return (
    <div className="container section section--tight" aria-busy="true">
      <p className="muted" role="status">
        Checking your account…
      </p>
    </div>
  );
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingPanel />;
  if (!user) {
    const next = `${location.pathname}${location.search}`;
    const loginPath = `/login?next=${encodeURIComponent(next)}`;
    return (
      <div className="container section section--tight">
        <div className="signin-prompt">
          <span className="signin-prompt__icon" aria-hidden="true">
            <Lock size={22} />
          </span>
          <h1>Sign in to continue</h1>
          <p>
            {location.pathname.startsWith('/exchange/new')
              ? 'You need a ReLoop account to submit an exchange request.'
              : 'You need a ReLoop account to use this page.'}
          </p>
          <div className="signin-prompt__actions">
            <Navigate to={loginPath} replace />
          </div>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

export function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingPanel />;
  if (!user) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  if (!isAdmin) {
    return (
      <Navigate
        to="/account"
        replace
        state={{ notice: 'That area is only available to ReLoop admins.' }}
      />
    );
  }
  return <>{children}</>;
}
