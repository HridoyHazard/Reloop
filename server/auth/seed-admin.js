import { adminCreateSchema } from '../../shared/auth-validation.js';
import { hashPassword as defaultHashPassword } from './password.js';

/**
 * Creates an admin account, or promotes an existing account to admin without
 * touching its password.
 *
 * @param {{
 *   repositories: { users: object },
 *   email: string,
 *   password: string,
 *   displayName?: string,
 *   now?: () => Date,
 *   hashPassword?: (password: string) => Promise<string>,
 * }} input
 * @returns {Promise<{ created: boolean, promoted: boolean, userId: string }>}
 */
export async function createAdmin({
  repositories,
  email,
  password,
  displayName = 'ReLoop admin',
  now = () => new Date(),
  hashPassword = defaultHashPassword,
}) {
  const parsed = adminCreateSchema.safeParse({ email, password, displayName });
  if (!parsed.success) {
    const detail = parsed.error.issues.map((issue) => issue.message).join(' ');
    throw new Error(`Invalid admin account details: ${detail}`);
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const at = now().toISOString();
  const existing = await repositories.users.findOne({ email: normalizedEmail });

  if (existing) {
    if (existing.role === 'admin') {
      return { created: false, promoted: false, userId: existing._id };
    }
    await repositories.users.update(existing._id, { role: 'admin', updatedAt: at });
    return { created: false, promoted: true, userId: existing._id };
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const user = await repositories.users.insert({
    email: normalizedEmail,
    passwordHash,
    displayName: parsed.data.displayName,
    role: 'admin',
    status: 'active',
    studentStatus: 'not-student',
    phone: null,
    createdAt: at,
    updatedAt: at,
    lastLoginAt: null,
  });

  return { created: true, promoted: false, userId: user._id };
}

/**
 * Boot-time idempotent admin seed driven by ADMIN_EMAIL and ADMIN_PASSWORD.
 *
 * @param {{
 *   repositories: { users: object },
 *   env?: Record<string, string | undefined>,
 *   now?: () => Date,
 *   hashPassword?: (password: string) => Promise<string>,
 * }} input
 * @returns {Promise<{ skipped: true } | { skipped: false, created: boolean, promoted: boolean, userId: string }>}
 */
export async function seedAdmin({
  repositories,
  env = process.env,
  now = () => new Date(),
  hashPassword = defaultHashPassword,
}) {
  const email = typeof env.ADMIN_EMAIL === 'string' ? env.ADMIN_EMAIL.trim() : '';
  const password = typeof env.ADMIN_PASSWORD === 'string' ? env.ADMIN_PASSWORD : '';

  if (!email || !password) return { skipped: true };

  try {
    const result = await createAdmin({
      repositories,
      email,
      password,
      displayName: env.ADMIN_DISPLAY_NAME?.trim() || 'ReLoop admin',
      now,
      hashPassword,
    });
    return { skipped: false, ...result };
  } catch (error) {
    throw new Error(`Could not seed an admin from ADMIN_EMAIL and ADMIN_PASSWORD: ${error.message}`, {
      cause: error,
    });
  }
}
