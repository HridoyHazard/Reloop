import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, UserRound } from 'lucide-react';
import { useAuth } from '../lib/auth';

export function AccountMenu() {
  const { user, loading, isAdmin, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;

    function handlePointer(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (loading) {
    return <span className="account-menu__loading" aria-hidden="true" />;
  }

  if (!user) {
    return (
      <Link to="/login" className="account-menu__signin">
        <UserRound size={16} aria-hidden="true" />
        Sign in
      </Link>
    );
  }

  async function handleSignOut() {
    setOpen(false);
    await signOut();
    navigate('/');
  }

  return (
    <div className="account-menu" ref={menuRef}>
      <button
        ref={buttonRef}
        type="button"
        className="account-menu__button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu: ${user.displayName}`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="account-menu__avatar" aria-hidden="true">
          {user.displayName.slice(0, 1).toUpperCase()}
        </span>
        <span className="account-menu__name">{user.displayName.split(' ')[0]}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>

      {open ? (
        <div className="account-menu__panel" role="menu" aria-label="Account">
          <div className="account-menu__identity">
            <strong>{user.displayName}</strong>
            <span>{user.email}</span>
            {user.studentStatus === 'pending-id-check' ? (
              <small>Student status pending ID check</small>
            ) : null}
          </div>
          <Link to="/account" role="menuitem" className="account-menu__item" onClick={() => setOpen(false)}>
            <LayoutDashboard size={17} aria-hidden="true" />
            Dashboard
          </Link>
          <Link to="/account/listings" role="menuitem" className="account-menu__item" onClick={() => setOpen(false)}>
            My listings
          </Link>
          <Link to="/account/exchanges" role="menuitem" className="account-menu__item" onClick={() => setOpen(false)}>
            My exchanges
          </Link>
          <Link to="/account/purchases" role="menuitem" className="account-menu__item" onClick={() => setOpen(false)}>
            My purchases
          </Link>
          {isAdmin ? (
            <Link to="/admin" role="menuitem" className="account-menu__item" onClick={() => setOpen(false)}>
              Admin console
            </Link>
          ) : null}
          <button type="button" role="menuitem" className="account-menu__item" onClick={handleSignOut}>
            <LogOut size={17} aria-hidden="true" />
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}
