// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import {
  fetchCurrentUser,
  loginAccount,
  logoutAccount,
  registerAccount,
} from './api-auth';
import { ApiError } from './api';
import { AuthProvider, useAuth } from './auth';
import type { AuthUser } from '../types';

vi.mock('./api-auth', () => ({
  fetchCurrentUser: vi.fn(),
  loginAccount: vi.fn(),
  logoutAccount: vi.fn(),
  registerAccount: vi.fn(),
  changePassword: vi.fn(),
}));

const mockedFetchCurrentUser = vi.mocked(fetchCurrentUser);
const mockedLoginAccount = vi.mocked(loginAccount);
const mockedLogoutAccount = vi.mocked(logoutAccount);
const mockedRegisterAccount = vi.mocked(registerAccount);

const student: AuthUser = {
  id: 'u-1',
  email: 'ada@ucl.ac.uk',
  displayName: 'Ada Lovelace',
  role: 'student',
  status: 'active',
  studentStatus: 'verified',
  phone: null,
  createdAt: '2026-12-20T12:00:00.000Z',
};

const admin: AuthUser = { ...student, id: 'u-admin', role: 'admin', displayName: 'ReLoop Admin' };

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AuthProvider', () => {
  it('loads the signed-in user from /api/auth/me', async () => {
    mockedFetchCurrentUser.mockResolvedValueOnce(student);

    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toEqual(student);
    expect(result.current.isAdmin).toBe(false);
  });

  it('exposes isAdmin for admin accounts', async () => {
    mockedFetchCurrentUser.mockResolvedValueOnce(admin);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isAdmin).toBe(true);
  });

  it('treats a 401 from /api/auth/me as signed out', async () => {
    mockedFetchCurrentUser.mockRejectedValueOnce(
      new ApiError('Sign in required', 401, 'unauthenticated'),
    );

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull();
    expect(result.current.isAdmin).toBe(false);
  });

  it('signs in, registers and signs out', async () => {
    mockedFetchCurrentUser.mockResolvedValueOnce(null);
    mockedLoginAccount.mockResolvedValueOnce(student);
    mockedRegisterAccount.mockResolvedValueOnce(admin);
    mockedLogoutAccount.mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull();

    await act(async () => {
      await result.current.signIn('ada@ucl.ac.uk', 'correct horse battery staple');
    });
    expect(mockedLoginAccount).toHaveBeenCalledWith({
      email: 'ada@ucl.ac.uk',
      password: 'correct horse battery staple',
    });
    expect(result.current.user).toEqual(student);

    await act(async () => {
      await result.current.signOut();
    });
    expect(mockedLogoutAccount).toHaveBeenCalledTimes(1);
    expect(result.current.user).toBeNull();

    await act(async () => {
      await result.current.register({
        displayName: 'ReLoop Admin',
        email: 'admin@reloop.test',
        password: 'correct horse battery staple',
        isStudent: true,
      });
    });
    expect(result.current.user).toEqual(admin);
    expect(result.current.isAdmin).toBe(true);
  });

  it('still clears local state when sign-out fails', async () => {
    mockedFetchCurrentUser.mockResolvedValueOnce(student);
    mockedLogoutAccount.mockRejectedValueOnce(new Error('offline'));

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.user).toEqual(student));

    await act(async () => {
      await result.current.signOut();
    });
    expect(result.current.user).toBeNull();
  });
});
