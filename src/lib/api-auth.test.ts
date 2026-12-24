import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  changePassword,
  fetchCurrentUser,
  loginAccount,
  logoutAccount,
  registerAccount,
} from './api-auth';

function mockFetch(data: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({ data }),
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('auth API client', () => {
  it('fetches the current user and returns null when signed out', async () => {
    const fetchMock = mockFetch({ user: { id: 'u-1', email: 'ada@ucl.ac.uk' } });
    expect(await fetchCurrentUser()).toEqual({ id: 'u-1', email: 'ada@ucl.ac.uk' });
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/auth/me');

    mockFetch({ user: null });
    expect(await fetchCurrentUser()).toBeNull();
  });

  it('logs in, registers, changes password and logs out with JSON bodies', async () => {
    let fetchMock = mockFetch({ user: { id: 'u-1' } });
    expect(await loginAccount({ email: 'ada@ucl.ac.uk', password: 'secret' })).toEqual({
      id: 'u-1',
    });
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/auth/login');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({
      email: 'ada@ucl.ac.uk',
      password: 'secret',
    });

    fetchMock = mockFetch({ user: { id: 'u-2' } });
    expect(
      await registerAccount({
        displayName: 'Ada',
        email: 'ada@ucl.ac.uk',
        password: 'correct horse battery staple',
        isStudent: true,
      }),
    ).toEqual({ id: 'u-2' });
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/auth/register');

    fetchMock = mockFetch({ user: { id: 'u-1', email: 'new@ucl.ac.uk' } });
    expect(
      await changePassword({ currentPassword: 'old password', newPassword: 'new password' }),
    ).toEqual({ id: 'u-1', email: 'new@ucl.ac.uk' });
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/auth/password');

    fetchMock = mockFetch(undefined, 204);
    await expect(logoutAccount()).resolves.toBeUndefined();
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/auth/logout');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
  });
});
