import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, UserRound } from 'lucide-react';
import { useAuth } from '../lib/auth';

interface AccountMenuProps {
  onNavigate?: () => void;
  onOpenChange?: (open: boolean) => void;
}

export function AccountMenu({ onNavigate, onOpenChange }: AccountMenuProps = {}) {
  const { user, loading, isAdmin, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusOnOpen = useRef<'first' | 'last' | null>(null);
  const navigate = useNavigate();

  const menuItems = useCallback((): HTMLElement[] => {
    return Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
  }, []);

  const focusItem = useCallback((position: 'first' | 'last') => {
    const items = menuItems();
    if (items.length === 0) return;
    (position === 'first' ? items[0] : items[items.length - 1]).focus();
  }, [menuItems]);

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

  useEffect(() => {
    if (!open || !focusOnOpen.current) return;
    focusItem(focusOnOpen.current);
    focusOnOpen.current = null;
  }, [focusItem, open]);

  if (loading) {
    return <span className="account-menu__loading" aria-hidden="true" />;
  }

  if (!user) {
    return (
      <Link to="/login" className="account-menu__signin" onClick={onNavigate}>
        <UserRound size={16} aria-hidden="true" />
        Sign in
      </Link>
    );
  }

  async function handleSignOut() {
    setOpen(false);
    onOpenChange?.(false);
    await signOut();
    onNavigate?.();
    navigate('/');
  }

  function handleButtonKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (open) {
      focusItem(event.key === 'ArrowDown' ? 'first' : 'last');
      return;
    }
    focusOnOpen.current = event.key === 'ArrowDown' ? 'first' : 'last';
    setOpen(true);
    onOpenChange?.(true);
  }

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const items = menuItems();
    if (items.length === 0) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);

    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      items[0].focus();
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1].focus();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

    event.preventDefault();
    const offset = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex =
      currentIndex === -1
        ? offset === 1
          ? 0
          : items.length - 1
        : (currentIndex + offset + items.length) % items.length;
    items[nextIndex].focus();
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
        onClick={() => {
          const next = !open;
          setOpen(next);
          onOpenChange?.(next);
        }}
        onKeyDown={handleButtonKeyDown}
      >
        <span className="account-menu__avatar" aria-hidden="true">
          <UserRound size={15} />
        </span>
        <span className="account-menu__name">{user.displayName.split(' ')[0]}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>

      {open ? (
        <div
          className="account-menu__panel"
          role="menu"
          aria-label="Account"
          onKeyDown={handleMenuKeyDown}
        >
          <div className="account-menu__identity">
            <strong>{user.displayName}</strong>
            <span>{user.email}</span>
            {user.studentStatus === 'pending-id-check' ? (
              <small>Student status pending ID check</small>
            ) : null}
          </div>
          <Link to="/account" role="menuitem" className="account-menu__item" onClick={() => { setOpen(false); onNavigate?.(); }}>
            <LayoutDashboard size={17} aria-hidden="true" />
            Dashboard
          </Link>
          <Link to="/account/listings" role="menuitem" className="account-menu__item" onClick={() => { setOpen(false); onNavigate?.(); }}>
            My listings
          </Link>
          <Link to="/account/exchanges" role="menuitem" className="account-menu__item" onClick={() => { setOpen(false); onNavigate?.(); }}>
            My exchanges
          </Link>
          <Link to="/account/purchases" role="menuitem" className="account-menu__item" onClick={() => { setOpen(false); onNavigate?.(); }}>
            My purchases
          </Link>
          {isAdmin ? (
            <Link to="/admin" role="menuitem" className="account-menu__item" onClick={() => { setOpen(false); onNavigate?.(); }}>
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
