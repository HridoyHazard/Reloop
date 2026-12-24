import type { ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ADMIN_TABS, adminTabForPath } from '../../lib/dashboard';
import { usePageTitle } from '../../lib/usePageTitle';

interface AdminLayoutProps {
  active?: string;
  children?: ReactNode;
}

export function AdminLayout({ active, children }: AdminLayoutProps) {
  const location = useLocation();
  const derived = adminTabForPath(location.pathname);
  const activeTab = active
    ? ADMIN_TABS.find((tab) => tab.key === active) ?? derived
    : derived;

  usePageTitle(`${activeTab.title} — Admin — ReLoop Tech`);

  return (
    <div className="dash">
      <div className="container">
        <div className="dash__header">
          <div>
            <p className="eyebrow">ReLoop admin</p>
            <h1>{activeTab.title}</h1>
            <p>{activeTab.description}</p>
          </div>
          <Link to="/account" className="btn btn--outline">
            Back to account
          </Link>
        </div>

        <nav className="dash__tabs" aria-label="Admin sections">
          {ADMIN_TABS.map((tab) => (
            <Link
              key={tab.key}
              to={tab.to}
              className="dash__tab"
              aria-current={tab.key === activeTab.key ? 'page' : undefined}
            >
              {tab.label}
            </Link>
          ))}
        </nav>

        {children ?? <Outlet />}
      </div>
    </div>
  );
}
