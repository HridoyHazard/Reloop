import { describe, expect, it } from 'vitest';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  loginSchema,
  passwordChangeSchema,
  registerSchema,
  studentStatusFor,
} from './auth-validation.js';

const strongPassword = 'correct horse battery staple';

describe('registration schema', () => {
  it('accepts a valid registration', () => {
    const result = registerSchema.safeParse({
      displayName: 'Ada Lovelace',
      email: 'ada@ucl.ac.uk',
      password: strongPassword,
    });

    expect(result.success).toBe(true);
  });

  it('trims the display name and enforces its length', () => {
    expect(registerSchema.safeParse({ displayName: ' A ', email: 'ada@ucl.ac.uk', password: strongPassword }).success).toBe(false);
    expect(registerSchema.safeParse({ displayName: 'A'.repeat(61), email: 'ada@ucl.ac.uk', password: strongPassword }).success).toBe(false);
  });

  it('rejects an invalid email', () => {
    const result = registerSchema.safeParse({ displayName: 'Ada Lovelace', email: 'not-an-email', password: strongPassword });

    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toContain('email');
  });

  it('enforces the 12 character minimum', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(12);
    const result = registerSchema.safeParse({ displayName: 'Ada Lovelace', email: 'ada@ucl.ac.uk', password: 'elevenchars' });

    expect(result.success).toBe(false);
    expect(result.error.issues.some((issue) => issue.path.includes('password'))).toBe(true);
  });

  it('enforces the 200 character maximum', () => {
    expect(PASSWORD_MAX_LENGTH).toBe(200);
    expect(registerSchema.safeParse({ displayName: 'Ada Lovelace', email: 'ada@ucl.ac.uk', password: 'a'.repeat(201) }).success).toBe(false);
  });

  it('rejects common passwords regardless of case', () => {
    expect(registerSchema.safeParse({ displayName: 'Ada Lovelace', email: 'ada@ucl.ac.uk', password: 'password1234' }).success).toBe(false);
    expect(registerSchema.safeParse({ displayName: 'Ada Lovelace', email: 'ada@ucl.ac.uk', password: 'Password1234' }).success).toBe(false);
  });

  it('rejects a password made only of spaces', () => {
    const result = registerSchema.safeParse({
      displayName: 'Ada Lovelace',
      email: 'ada@ucl.ac.uk',
      password: '            ',
    });
    expect(result.success).toBe(false);
    expect(result.error.issues.some((issue) => issue.message === 'Password cannot be only spaces')).toBe(true);
  });

  it('strips unknown fields so role or status cannot be supplied', () => {
    const result = registerSchema.safeParse({
      displayName: 'Ada Lovelace',
      email: 'ada@ucl.ac.uk',
      password: strongPassword,
      role: 'admin',
      status: 'active',
      studentStatus: 'verified',
    });

    expect(result.success).toBe(true);
    expect(result.data).not.toHaveProperty('role');
    expect(result.data).not.toHaveProperty('status');
    expect(result.data).not.toHaveProperty('studentStatus');
  });
});

describe('login and password change schemas', () => {
  it('requires an email and password to log in', () => {
    expect(loginSchema.safeParse({ email: 'ada@ucl.ac.uk', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'bad', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'ada@ucl.ac.uk' }).success).toBe(false);
  });

  it('requires the current password and a policy-compliant new password', () => {
    expect(passwordChangeSchema.safeParse({ currentPassword: 'old password', newPassword: strongPassword }).success).toBe(true);
    expect(passwordChangeSchema.safeParse({ newPassword: strongPassword }).success).toBe(false);
    expect(passwordChangeSchema.safeParse({ currentPassword: 'old password', newPassword: 'short' }).success).toBe(false);
  });
});

describe('student status derivation', () => {
  it('verifies .ac.uk addresses instantly', () => {
    expect(studentStatusFor('ada@ucl.ac.uk')).toBe('verified');
    expect(studentStatusFor('ADA@IMPERIAL.AC.UK')).toBe('verified');
  });

  it('marks other student addresses as pending ID check', () => {
    expect(studentStatusFor('ada@gmail.com')).toBe('pending-id-check');
  });

  it('marks non-students as not-student', () => {
    expect(studentStatusFor('ada@ucl.ac.uk', false)).toBe('not-student');
    expect(studentStatusFor('ada@gmail.com', false)).toBe('not-student');
  });
});
