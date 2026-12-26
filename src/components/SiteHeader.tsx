import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import { Logo } from './Logo';
import { AccountMenu } from './AccountMenu';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';

const NAV_ITEMS = [
  { to: '/services', label: 'Repairs & prices' },
  { to: '/exchange', label: 'Exchange' },
  { to: '/market', label: 'Used parts' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/impact', label: 'Impact' },
  { to: '/help', label: 'Help' },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const toggleRef = useRef<HTMLButtonElement>(null);
  useBodyScrollLock(open);

  // Browser back/forward should never leave the mobile disclosure or its
  // scroll lock behind. Link clicks close it in their own handlers.
  useEffect(() => {
    const closeMenu = () => setOpen(false);
    window.addEventListener('popstate', closeMenu);
    return () => window.removeEventListener('popstate', closeMenu);
  }, []);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const desktop = window.matchMedia('(min-width: 1181px)');
    const handleChange = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false);
    };
    desktop.addEventListener('change', handleChange);
    return () => desktop.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `nav-link${isActive ? ' nav-link--active' : ''}`;

  return (
    <header className={`site-header${open ? ' is-menu-open' : ''}`}>
      <div className="container site-header__inner">
        <Logo onNavigate={() => setOpen(false)} />

        <nav className="primary-nav" aria-label="Primary">
          <ul className="primary-nav__list">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} className={navClass}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="site-header__actions">
          <NavLink to="/manage" className={`header__manage${location.pathname === '/manage' ? ' is-active' : ''}`}>
            Manage booking
          </NavLink>
          <AccountMenu
            onNavigate={() => setOpen(false)}
            onOpenChange={(isOpen) => {
              if (isOpen) setOpen(false);
            }}
          />
          <Link
            to="/book"
            className="btn btn--primary btn--sm site-header__cta"
            onClick={() => setOpen(false)}
          >
            Book a repair
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <button
            ref={toggleRef}
            type="button"
            className="menu-toggle"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={24} aria-hidden="true" /> : <Menu size={24} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <nav
        id="mobile-nav"
        className={`mobile-nav${open ? ' is-open' : ''}`}
        aria-label="Mobile"
        hidden={!open}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('a')) setOpen(false);
        }}
      >
        <ul className="mobile-nav__list">
          {NAV_ITEMS.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} className={navClass}>
                {item.label}
              </NavLink>
            </li>
          ))}
          <li>
            <NavLink to="/manage" className={navClass}>
              Manage booking
            </NavLink>
          </li>
          <li>
            <NavLink to="/account" className={navClass}>
              My account
            </NavLink>
          </li>
        </ul>
        <div className="mobile-nav__footer">
          <Link to="/book" className="btn btn--primary btn--block">
            Book a repair
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <p>Questions first? <a href="mailto:hello@relooptech.co.uk">hello@relooptech.co.uk</a></p>
        </div>
      </nav>
    </header>
  );
}
