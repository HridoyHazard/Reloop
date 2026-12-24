// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AdminRoute, RequireAuth } from './RouteGuards';
import { useAuth, type AuthContextValue } from '../lib/auth';
import type { AuthUser } from '../types';

vi.mock('../lib/auth', () => ({
  useAuth: vi.fn(),
}));

const mockedUseAuth = vi.mocked(useAuth);

const STUDENT: AuthUser = {
  id: 'u-1',
  email: 'ada@ucl.ac.uk',
  displayName: 'Ada Student',
  role: 'student',
  status: 'active',
  studentStatus: 'verified',
  phone: null,
  createdAt: '2026-09-01T10:00:00.000Z',
};

const ADMIN: AuthUser = { ...STUDENT, id: 'u-admin', role: 'admin' };

function authValue(overrides: Partial<AuthContextValue>): AuthContextValue {
  return {
    user: null,
    loading: false,
    isAdmin: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    register: vi.fn(),
    refresh: vi.fn(),
    ...overrides,
  };
}

function AccountNotice() {
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice ?? '';
  return <p>Account page: {notice}</p>;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminRoute', () => {
  it('redirects signed-out visitors to login with the next path', async () => {
    mockedUseAuth.mockReturnValue(authValue({ user: null, loading: false, isAdmin: false }));
    render(
      <MemoryRouter initialEntries={['/admin?tab=reports']}>
        <Routes>
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <p>Admin area</p>
              </AdminRoute>
            }
          />
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Login page')).toBeInTheDocument();
  });

  it('redirects non-admins to the account dashboard with a clear notice', async () => {
    mockedUseAuth.mockReturnValue(authValue({ user: STUDENT, loading: false, isAdmin: false }));
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <p>Admin area</p>
              </AdminRoute>
            }
          />
          <Route path="/account" element={<AccountNotice />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(
      await screen.findByText('Account page: That area is only available to ReLoop admins.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Admin area')).not.toBeInTheDocument();
  });

  it('renders children for admins and a loading state while auth is loading', () => {
    mockedUseAuth.mockReturnValue(authValue({ user: ADMIN, loading: false, isAdmin: true }));
    const first = render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <p>Admin area</p>
              </AdminRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Admin area')).toBeInTheDocument();
    first.unmount();

    mockedUseAuth.mockReturnValue(authValue({ user: null, loading: true, isAdmin: false }));
    render(
      <MemoryRouter>
        <AdminRoute>
          <p>Admin area</p>
        </AdminRoute>
      </MemoryRouter>,
    );
    expect(screen.getByText('Checking your account…')).toBeInTheDocument();
  });
});

describe('RequireAuth', () => {
  it('renders children for signed-in users and redirects signed-out users to login', async () => {
    mockedUseAuth.mockReturnValue(authValue({ user: STUDENT, loading: false }));
    const first = render(
      <MemoryRouter initialEntries={['/account']}>
        <Routes>
          <Route
            path="/account"
            element={
              <RequireAuth>
                <p>Private area</p>
              </RequireAuth>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Private area')).toBeInTheDocument();
    first.unmount();

    mockedUseAuth.mockReturnValue(authValue({ user: null, loading: false }));
    render(
      <MemoryRouter initialEntries={['/market/new']}>
        <Routes>
          <Route
            path="/market/new"
            element={
              <RequireAuth>
                <p>Private area</p>
              </RequireAuth>
            }
          />
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Login page')).toBeInTheDocument();
    expect(screen.queryByText('Private area')).not.toBeInTheDocument();
  });
});
