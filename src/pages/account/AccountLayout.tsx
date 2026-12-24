import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { CircleAlert, RefreshCw } from 'lucide-react';
import type { AccountSummary } from '../../types';
import { getAccountSummary } from '../../lib/api-account';
import { ApiError } from '../../lib/api';
import {
  ACCOUNT_TABS,
  accountTabForPath,
  type AccountLayoutContext,
} from '../../lib/dashboard';
import { usePageTitle } from '../../lib/usePageTitle';

interface SummaryState {
  key: string;
  summary?: AccountSummary;
  error?: string;
  status?: number | null;
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Your session has expired. Sign in again to see your account.';
    return error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return "We couldn't load your account summary. Check your connection and try again.";
}

export function AccountLayout() {
  const location = useLocation();
  const activeTab = accountTabForPath(location.pathname);
  const locationNotice =
    (location.state as { notice?: string } | null)?.notice ?? null;

  usePageTitle(`${activeTab.title} — ReLoop Tech`);

  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<SummaryState | null>(null);
  const key = String(attempt);

  useEffect(() => {
    let active = true;
    const currentKey = String(attempt);
    getAccountSummary()
      .then((summary) => {
        if (!active) return;
        setState({ key: currentKey, summary, error: undefined, status: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState({
          key: currentKey,
          summary: undefined,
          error: messageFor(error),
          status: error instanceof ApiError ? error.status : null,
        });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const current = state?.key === key ? state : null;
  const summary = current?.summary ?? state?.summary ?? null;
  const loading = !current;
  const error = current?.error ?? null;
  const errorStatus = current?.status ?? null;

  const context: AccountLayoutContext = {
    summary,
    loading,
    error,
    refresh: () => setAttempt((value) => value + 1),
  };

  return (
    <div className="dash">
      <div className="container">
        <div className="dash__header">
          <div>
            <p className="eyebrow">Your account</p>
            <h1>{activeTab.title}</h1>
            <p>{activeTab.description}</p>
          </div>
          <Link to="/market/new" className="btn btn--outline">
            List a part
          </Link>
        </div>

        <nav className="dash__tabs" aria-label="Account sections">
          {ACCOUNT_TABS.map((tab) => {
            const isActive = tab.key === activeTab.key;
            const count = tab.countKey && summary ? summary[tab.countKey] : null;
            return (
              <Link
                key={tab.key}
                to={tab.to}
                className="dash__tab"
                aria-current={isActive ? 'page' : undefined}
              >
                {tab.label}
                {count !== null ? (
                  <span className="dash__tab-count" aria-hidden="true">
                    {count}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="mp-stack">
          {locationNotice ? (
            <div className="mp-notice mp-notice--info" role="status">
              <CircleAlert size={19} aria-hidden="true" />
              <span>{locationNotice}</span>
            </div>
          ) : null}

          {error ? (
            <div className="inline-alert inline-alert--error" role="alert">
              <CircleAlert size={20} aria-hidden="true" />
              <div>
                <p>{error}</p>
                {errorStatus === 401 ? (
                  <p>
                    <Link
                      to={`/login?next=${encodeURIComponent(location.pathname)}`}
                      className="inline-alert__action"
                    >
                      Sign in again
                    </Link>
                  </p>
                ) : (
                  <button
                    type="button"
                    className="inline-alert__action"
                    onClick={() => setAttempt((value) => value + 1)}
                  >
                    <RefreshCw size={15} aria-hidden="true" />
                    Try again
                  </button>
                )}
              </div>
            </div>
          ) : null}

          <Outlet context={context} />
        </div>
      </div>
    </div>
  );
}
