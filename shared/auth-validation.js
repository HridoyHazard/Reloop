import { z } from 'zod';
import { isStudentEmail } from './pricing.js';

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 200;

/**
 * A short embedded blocklist of the passwords most likely to be tried against
 * a student marketplace. Compared case-insensitively. This is a speed bump,
 * not a substitute for the 12-character minimum.
 */
export const COMMON_PASSWORDS = Object.freeze([
  'password1234',
  'password12345',
  '123456789012',
  '1234567890123',
  'qwertyuiop12',
  'qwertyuiop123',
  'iloveyou1234',
  'welcome12345',
  'letmein12345',
  'admin1234567',
  'abc123456789',
  'football1234',
  'monkey123456',
  'dragon123456',
  'sunshine1234',
  'princess1234',
  'trustno1trustno1',
  'changeme1234',
  'reloop123456',
  'student12345',
]);

/**
 * @param {unknown} password
 * @returns {boolean}
 */
export function isCommonPassword(password) {
  if (typeof password !== 'string') return false;
  return COMMON_PASSWORDS.includes(password.trim().toLowerCase());
}

const emailSchema = z
  .string({ required_error: 'Enter your email address', invalid_type_error: 'Enter your email address' })
  .trim()
  .min(1, 'Enter your email address')
  .max(254, 'Email address is too long')
  .email('Enter a valid email address');

const displayNameSchema = z
  .string({ required_error: 'Enter your name', invalid_type_error: 'Enter your name' })
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(60, 'Name must be 60 characters or fewer');

const passwordSchema = z
  .string({ required_error: 'Enter a password', invalid_type_error: 'Enter a password' })
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer`)
  .refine((value) => !isCommonPassword(value), {
    message: 'That password is too common. Choose something less predictable',
  });

export const registerSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
  isStudent: z
    .boolean({ invalid_type_error: 'Tell us whether you are a student' })
    .optional()
    .default(true),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ required_error: 'Enter your password', invalid_type_error: 'Enter your password' })
    .min(1, 'Enter your password')
    .max(PASSWORD_MAX_LENGTH + 50, 'Password is too long'),
});

export const passwordChangeSchema = z.object({
  currentPassword: z
    .string({ required_error: 'Enter your current password', invalid_type_error: 'Enter your current password' })
    .min(1, 'Enter your current password')
    .max(PASSWORD_MAX_LENGTH + 50, 'Password is too long'),
  newPassword: passwordSchema,
});

export const adminCreateSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema.optional().default('ReLoop admin'),
});

/**
 * @param {string} email
 * @param {boolean} [isStudent]
 * @returns {'verified' | 'pending-id-check' | 'not-student'}
 */
export function studentStatusFor(email, isStudent = true) {
  if (!isStudent) return 'not-student';
  return isStudentEmail(email) ? 'verified' : 'pending-id-check';
}
