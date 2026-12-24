import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import {
  loginSchema,
  passwordChangeSchema,
  registerSchema,
  studentStatusFor,
} from '../../shared/auth-validation.js';
import { CSRF_COOKIE, createCsrfToken } from '../auth/csrf.js';
import { parseCookies, serializeCookie } from '../auth/cookies.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import {
  SESSION_TTL_MS,
  createSession,
  revokeSession,
  revokeUserSessions,
  sessionCookieName,
} from '../auth/sessions.js';

const SESSION_MAX_AGE_SECONDS = Math.floor(SESSION_TTL_MS / 1000);

const RATE_LIMIT_MESSAGES = {
  register: 'Too many accounts created from this connection. Please try again later.',
  loginIp: 'Too many sign-in attempts. Please wait a few minutes and try again.',
  loginEmail: 'Too many sign-in attempts for this email. Please wait a few minutes and try again.',
  password: 'Too many password attempts. Please wait a few minutes and try again.',
};

function rateLimitResponse(message) {
  return { error: { code: 'rate_limited', message } };
}

function validationError(res, error) {
  return res.status(422).json({
    error: {
      code: 'validation_error',
      message: 'Please check the highlighted details and try again.',
      details: error.issues.map((issue) => ({
        field: issue.path.join('.') || 'form',
        message: issue.message,
      })),
    },
  });
}

/**
 * Shape returned to the client. Never includes the password hash or internal
 * storage fields.
 *
 * @param {object | null | undefined} user
 */
export function publicUser(user) {
  if (!user) return null;
  return {
    id: user._id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    studentStatus: user.studentStatus,
    phone: user.phone ?? null,
    createdAt: user.createdAt,
  };
}

function sessionCookieOptions(secureCookies, httpOnly) {
  return {
    httpOnly,
    secure: secureCookies,
    sameSite: 'Lax',
    path: '/',
    maxAgeSeconds: SESSION_MAX_AGE_SECONDS,
  };
}

function setSessionCookie(res, token, secureCookies) {
  res.append(
    'Set-Cookie',
    serializeCookie(sessionCookieName(), token, sessionCookieOptions(secureCookies, true)),
  );
}

function clearSessionCookie(res, secureCookies) {
  res.append(
    'Set-Cookie',
    serializeCookie(sessionCookieName(), '', {
      ...sessionCookieOptions(secureCookies, true),
      maxAgeSeconds: 0,
    }),
  );
}

function ensureCsrfCookie(req, res, secureCookies) {
  const existing = parseCookies(req.headers.cookie)[CSRF_COOKIE];
  if (existing) return;
  res.append(
    'Set-Cookie',
    serializeCookie(CSRF_COOKIE, createCsrfToken(), sessionCookieOptions(secureCookies, false)),
  );
}

let dummyHashPromise = null;

function getDummyHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword('reloop-timing-equaliser-not-a-real-password');
  }
  return dummyHashPromise;
}

function normaliseEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * @param {{
 *   repositories: { users: object, sessions: object },
 *   auth: { csrfProtection: Function, requireAuth: Function },
 *   now?: () => Date,
 *   secureCookies?: boolean,
 *   enableRateLimit?: boolean,
 * }} deps
 * @returns {import('express').Router}
 */
export function createAuthRouter({
  repositories,
  auth,
  now = () => new Date(),
  secureCookies = false,
  enableRateLimit = true,
}) {
  const { users, sessions } = repositories;
  const router = express.Router();

  router.use(auth.csrfProtection);

  const guards = {
    register: [],
    login: [],
    password: [],
  };

  if (enableRateLimit) {
    const baseOptions = {
      standardHeaders: 'draft-7',
      legacyHeaders: false,
    };

    guards.register = [
      rateLimit({
        ...baseOptions,
        windowMs: 60 * 60 * 1000,
        limit: 5,
        message: rateLimitResponse(RATE_LIMIT_MESSAGES.register),
      }),
    ];

    guards.login = [
      rateLimit({
        ...baseOptions,
        windowMs: 15 * 60 * 1000,
        limit: 10,
        message: rateLimitResponse(RATE_LIMIT_MESSAGES.loginIp),
      }),
      rateLimit({
        ...baseOptions,
        windowMs: 15 * 60 * 1000,
        limit: 5,
        keyGenerator: (req) => {
          const email = normaliseEmail(req.body?.email) || 'unknown';
          const ip = req.ip ? ipKeyGenerator(req.ip) : 'no-ip';
          return `${email}|${ip}`;
        },
        message: rateLimitResponse(RATE_LIMIT_MESSAGES.loginEmail),
      }),
    ];

    guards.password = [
      rateLimit({
        ...baseOptions,
        windowMs: 15 * 60 * 1000,
        limit: 10,
        message: rateLimitResponse(RATE_LIMIT_MESSAGES.password),
      }),
    ];
  }

  router.get('/me', (req, res) => {
    ensureCsrfCookie(req, res, secureCookies);
    return res.json({ data: { user: publicUser(req.user) } });
  });

  router.post('/register', ...guards.register, async (req, res) => {
    const parsed = registerSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(res, parsed.error);

    const email = parsed.data.email.toLowerCase();
    const existing = await users.findOne({ email });
    if (existing) {
      return res.status(409).json({
        error: {
          code: 'email_taken',
          message: 'An account with that email already exists. Try signing in instead.',
        },
      });
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const at = now().toISOString();

    let user;
    try {
      user = await users.insert({
        email,
        passwordHash,
        displayName: parsed.data.displayName,
        role: 'student',
        status: 'active',
        studentStatus: studentStatusFor(email, parsed.data.isStudent),
        phone: null,
        createdAt: at,
        updatedAt: at,
        lastLoginAt: at,
      });
    } catch (error) {
      if (error?.code === 11000) {
        return res.status(409).json({
          error: {
            code: 'email_taken',
            message: 'An account with that email already exists. Try signing in instead.',
          },
        });
      }
      throw error;
    }

    const { token } = await createSession({ sessions, userId: user._id, now });
    setSessionCookie(res, token, secureCookies);
    ensureCsrfCookie(req, res, secureCookies);
    return res.status(201).json({ data: { user: publicUser(user) } });
  });

  router.post('/login', ...guards.login, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(res, parsed.error);

    const email = parsed.data.email.toLowerCase();
    const user = await users.findOne({ email });
    const hash = user?.passwordHash ?? (await getDummyHash());
    const valid = await verifyPassword(hash, parsed.data.password);

    if (!user || !valid) {
      return res.status(401).json({
        error: { code: 'invalid_credentials', message: 'Email or password is incorrect.' },
      });
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        error: {
          code: 'account_suspended',
          message: 'This account is suspended. Contact the ReLoop team if you think this is a mistake.',
        },
      });
    }

    const at = now().toISOString();
    const updated = await users.update(user._id, { lastLoginAt: at, updatedAt: at });
    const { token } = await createSession({ sessions, userId: user._id, now });
    setSessionCookie(res, token, secureCookies);
    ensureCsrfCookie(req, res, secureCookies);
    return res.json({ data: { user: publicUser(updated ?? user) } });
  });

  router.post('/logout', async (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    await revokeSession({ sessions, token: cookies[sessionCookieName()] });
    clearSessionCookie(res, secureCookies);
    return res.status(204).end();
  });

  router.post('/password', ...guards.password, auth.requireAuth, async (req, res) => {
    const parsed = passwordChangeSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(res, parsed.error);

    const currentMatches = await verifyPassword(req.user.passwordHash, parsed.data.currentPassword);
    if (!currentMatches) {
      return res.status(401).json({
        error: { code: 'invalid_password', message: 'Your current password is incorrect.' },
      });
    }

    const reusesCurrent = await verifyPassword(req.user.passwordHash, parsed.data.newPassword);
    if (reusesCurrent) {
      return res.status(422).json({
        error: {
          code: 'validation_error',
          message: 'Please check the highlighted details and try again.',
          details: [{ field: 'newPassword', message: 'Choose a password that differs from your current one' }],
        },
      });
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    const at = now().toISOString();
    const updated = await users.update(req.user._id, { passwordHash, updatedAt: at });
    await revokeUserSessions({ sessions, userId: req.user._id });

    const { token } = await createSession({ sessions, userId: req.user._id, now });
    setSessionCookie(res, token, secureCookies);
    ensureCsrfCookie(req, res, secureCookies);
    return res.json({ data: { user: publicUser(updated ?? req.user) } });
  });

  return router;
}
