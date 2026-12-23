import { request } from './api';
import type { AuthUser } from '../types';

export interface RegisterInput {
  displayName: string;
  email: string;
  password: string;
  isStudent: boolean;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const { user } = await request<{ user: AuthUser | null }>('/api/auth/me');
  return user ?? null;
}

export async function loginAccount(input: { email: string; password: string }): Promise<AuthUser> {
  const { user } = await request<{ user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return user;
}

export async function registerAccount(input: RegisterInput): Promise<AuthUser> {
  const { user } = await request<{ user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return user;
}

export async function logoutAccount(): Promise<void> {
  await request<void>('/api/auth/logout', { method: 'POST' });
}

export async function changePassword(input: ChangePasswordInput): Promise<AuthUser> {
  const { user } = await request<{ user: AuthUser }>('/api/auth/password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return user;
}
