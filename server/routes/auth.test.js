import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../app.js';
import { createMemoryDatabase } from '../db/memory.js';
import { createRepositories } from '../db/index.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');
const PASSWORD = 'correct horse battery staple';
const NEW_PASSWORD = 'a freshly chosen passphrase';

let tempDir;
let dataFile;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reloop-auth-'));
  dataFile = path.join(tempDir, 'bookings.json');
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function makeApp(overrides = {}) {
  const repositories = overrides.repositories ?? createRepositories(createMemoryDatabase());
  const app = createApp({
    dataFile,
    now: () => NOW,
    rateLimit: false,
    repositories,
    allowedOrigins: ['http://localhost:5173'],
    ...overrides,
  });
  return { app, repositories };
}

function setCookie(response, name) {
  const cookies = response.headers['set-cookie'] ?? [];
  const header = cookies.find((cookie) => cookie.startsWith(`${name}=`));
  if (!header) return null;
  const pair = header.split(';')[0];
  return { header, pair, value: decodeURIComponent(pair.slice(name.length + 1)) };
}

async function csrfFor(app) {
  const res = await request(app).get('/api/auth/me');
  const csrf = setCookie(res, 'reloop_csrf');
  return { pair: csrf.pair, token: csrf.value };
}

function mutate(app, method, route, { csrf, cookie, origin } = {}) {
  const cookies = [csrf?.pair, cookie].filter(Boolean).join('; ');
  const req = request(app)[method](route);
  if (cookies) req.set('Cookie', cookies);
  if (csrf?.token) req.set('X-CSRF-Token', csrf.token);
  if (origin) req.set('Origin', origin);
  return req;
}

async function register(app, overrides = {}) {
  const csrf = await csrfFor(app);
  const res = await mutate(app, 'post', '/api/auth/register', { csrf }).send({
    displayName: 'Ada Lovelace',
    email: 'ada@ucl.ac.uk',
    password: PASSWORD,
    ...overrides,
  });
  return { res, csrf, session: setCookie(res, 'reloop_session') };
}

describe('GET /api/auth/me', () => {
  it('returns a null user and issues a readable CSRF cookie when signed out', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { user: null } });

    const csrf = setCookie(res, 'reloop_csrf');
    expect(csrf).not.toBeNull();
    expect(csrf.value.length).toBeGreaterThanOrEqual(32);
    expect(csrf.header).not.toMatch(/HttpOnly/i);
    expect(csrf.header).toMatch(/SameSite=Lax/);
  });
});

describe('POST /api/auth/register', () => {
  it('creates a student account, signs them in and sets an HttpOnly session cookie', async () => {
    const { app, repositories } = makeApp();
    const { res, session } = await register(app);

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({
      email: 'ada@ucl.ac.uk',
      displayName: 'Ada Lovelace',
      role: 'student',
      status: 'active',
      studentStatus: 'verified',
    });
    expect(res.body.data.user.id).toEqual(expect.any(String));
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(res.body.data.user).not.toHaveProperty('_id');

    expect(session).not.toBeNull();
    expect(session.header).toMatch(/HttpOnly/);
    expect(session.header).toMatch(/SameSite=Lax/);
    expect(session.header).toMatch(/Path=\//);
    expect(session.header).toMatch(/Max-Age=604800/);
    expect(session.header).not.toMatch(/Secure/);

    const stored = await repositories.users.findOne({ email: 'ada@ucl.ac.uk' });
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
    expect(stored.passwordHash).not.toContain(PASSWORD);
    expect(stored.createdAt).toBe(NOW.toISOString());
  });

  it('marks non-ac.uk students as pending ID check and non-students as not-student', async () => {
    const { app } = makeApp();
    const pending = await register(app, { email: 'ada@gmail.com' });
    expect(pending.res.body.data.user.studentStatus).toBe('pending-id-check');

    const other = await register(app, { email: 'grace@mit.edu', isStudent: false });
    expect(other.res.body.data.user.studentStatus).toBe('not-student');
  });

  it('normalises email case and refuses duplicates with 409', async () => {
    const { app, repositories } = makeApp();
    const first = await register(app, { email: 'Ada@UCL.ac.uk' });
    expect(first.res.status).toBe(201);
    expect(first.res.body.data.user.email).toBe('ada@ucl.ac.uk');

    const csrf = await csrfFor(app);
    const duplicate = await mutate(app, 'post', '/api/auth/register', { csrf }).send({
      displayName: 'Another Ada',
      email: 'ADA@ucl.ac.uk',
      password: PASSWORD,
    });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('email_taken');
    expect(await repositories.users.count()).toBe(1);
  });

  it('rejects a weak or common password with a field-level 422', async () => {
    const { app } = makeApp();
    const short = await register(app, { password: 'short' });
    expect(short.res.status).toBe(422);
    expect(short.res.body.error.code).toBe('validation_error');
    expect(short.res.body.error.details).toContainEqual(
      expect.objectContaining({ field: 'password' }),
    );

    const common = await register(app, { email: 'grace@ucl.ac.uk', password: 'password1234' });
    expect(common.res.status).toBe(422);
    expect(common.res.body.error.details).toContainEqual(
      expect.objectContaining({ field: 'password' }),
    );
  });

  it('ignores client attempts to set role or status', async () => {
    const { app, repositories } = makeApp();
    const { res } = await register(app, { role: 'admin', status: 'suspended', studentStatus: 'not-student' });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('student');
    expect(res.body.data.user.status).toBe('active');
    expect(res.body.data.user.studentStatus).toBe('verified');
    expect(await repositories.users.count({ role: 'admin' })).toBe(0);
  });

  it('marks the session cookie Secure when secureCookies is enabled', async () => {
    const { app } = makeApp({ secureCookies: true });
    const { session } = await register(app);

    expect(session.header).toMatch(/Secure/);
  });
});

describe('POST /api/auth/login', () => {
  it('signs in with the right password and records the login time', async () => {
    const { app, repositories } = makeApp();
    await register(app);
    const csrf = await csrfFor(app);

    const res = await mutate(app, 'post', '/api/auth/login', { csrf }).send({
      email: 'ADA@ucl.ac.uk',
      password: PASSWORD,
    });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('ada@ucl.ac.uk');
    expect(setCookie(res, 'reloop_session')).not.toBeNull();
    const stored = await repositories.users.findOne({ email: 'ada@ucl.ac.uk' });
    expect(stored.lastLoginAt).not.toBeNull();
  });

  it('returns the same generic 401 for a wrong password and an unknown email', async () => {
    const { app } = makeApp();
    await register(app);
    const csrf = await csrfFor(app);

    const wrongPassword = await mutate(app, 'post', '/api/auth/login', { csrf }).send({
      email: 'ada@ucl.ac.uk',
      password: 'not the right password',
    });
    const unknownEmail = await mutate(app, 'post', '/api/auth/login', { csrf }).send({
      email: 'nobody@ucl.ac.uk',
      password: 'not the right password',
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe('invalid_credentials');
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(setCookie(wrongPassword, 'reloop_session')).toBeNull();
  });

  it('refuses a suspended account with the correct password and invalidates its sessions', async () => {
    const { app, repositories } = makeApp();
    const { session } = await register(app);
    const stored = await repositories.users.findOne({ email: 'ada@ucl.ac.uk' });
    await repositories.users.update(stored._id, { status: 'suspended' });

    const csrf = await csrfFor(app);
    const login = await mutate(app, 'post', '/api/auth/login', { csrf }).send({
      email: 'ada@ucl.ac.uk',
      password: PASSWORD,
    });

    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe('account_suspended');
    expect(setCookie(login, 'reloop_session')).toBeNull();

    const me = await request(app).get('/api/auth/me').set('Cookie', session.pair);
    expect(me.body.data.user).toBeNull();

    const wrongPassword = await mutate(app, 'post', '/api/auth/login', { csrf }).send({
      email: 'ada@ucl.ac.uk',
      password: 'definitely wrong',
    });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe('invalid_credentials');
  });

  it('returns 422 for malformed login input', async () => {
    const { app } = makeApp();
    const csrf = await csrfFor(app);
    const res = await mutate(app, 'post', '/api/auth/login', { csrf }).send({ email: 'not-an-email' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('validation_error');
  });
});

describe('GET /api/auth/me with a session', () => {
  it('returns the signed-in user without private fields', async () => {
    const { app } = makeApp();
    const { session } = await register(app);

    const res = await request(app).get('/api/auth/me').set('Cookie', session.pair);

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({
      email: 'ada@ucl.ac.uk',
      displayName: 'Ada Lovelace',
      role: 'student',
      studentStatus: 'verified',
    });
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
  });

  it('treats a revoked session cookie as signed out', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/auth/me').set('Cookie', 'reloop_session=not-a-real-token');

    expect(res.status).toBe(200);
    expect(res.body.data.user).toBeNull();
  });
});

describe('POST /api/auth/logout', () => {
  it('revokes the session and clears the cookie', async () => {
    const { app, repositories } = makeApp();
    const { session } = await register(app);
    const csrf = await csrfFor(app);

    const res = await mutate(app, 'post', '/api/auth/logout', { csrf, cookie: session.pair });

    expect(res.status).toBe(204);
    const cleared = setCookie(res, 'reloop_session');
    expect(cleared).not.toBeNull();
    expect(cleared.header).toMatch(/Max-Age=0/);

    const me = await request(app).get('/api/auth/me').set('Cookie', session.pair);
    expect(me.body.data.user).toBeNull();
    expect(await repositories.sessions.count()).toBe(0);
  });
});

describe('POST /api/auth/password', () => {
  it('requires authentication', async () => {
    const { app } = makeApp();
    const csrf = await csrfFor(app);

    const res = await mutate(app, 'post', '/api/auth/password', { csrf }).send({
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });

  it('refuses a wrong current password and leaves the password unchanged', async () => {
    const { app } = makeApp();
    const { session } = await register(app);
    const csrf = await csrfFor(app);

    const res = await mutate(app, 'post', '/api/auth/password', { csrf, cookie: session.pair }).send({
      currentPassword: 'not the current password',
      newPassword: NEW_PASSWORD,
    });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('invalid_password');

    const login = await mutate(app, 'post', '/api/auth/login', { csrf }).send({
      email: 'ada@ucl.ac.uk',
      password: PASSWORD,
    });
    expect(login.status).toBe(200);
  });

  it('changes the password, rotates the session and rejects the old credentials', async () => {
    const { app } = makeApp();
    const { session } = await register(app);
    const csrf = await csrfFor(app);

    const res = await mutate(app, 'post', '/api/auth/password', { csrf, cookie: session.pair }).send({
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    expect(res.status).toBe(200);
    const fresh = setCookie(res, 'reloop_session');
    expect(fresh).not.toBeNull();
    expect(fresh.value).not.toBe(session.value);

    const oldSession = await request(app).get('/api/auth/me').set('Cookie', session.pair);
    expect(oldSession.body.data.user).toBeNull();

    const newSession = await request(app).get('/api/auth/me').set('Cookie', fresh.pair);
    expect(newSession.body.data.user.email).toBe('ada@ucl.ac.uk');

    const oldLogin = await mutate(app, 'post', '/api/auth/login', { csrf }).send({
      email: 'ada@ucl.ac.uk',
      password: PASSWORD,
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await mutate(app, 'post', '/api/auth/login', { csrf }).send({
      email: 'ada@ucl.ac.uk',
      password: NEW_PASSWORD,
    });
    expect(newLogin.status).toBe(200);
  });

  it('returns 422 when the new password fails policy', async () => {
    const { app } = makeApp();
    const { session } = await register(app);
    const csrf = await csrfFor(app);

    const res = await mutate(app, 'post', '/api/auth/password', { csrf, cookie: session.pair }).send({
      currentPassword: PASSWORD,
      newPassword: 'short',
    });

    expect(res.status).toBe(422);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field: 'newPassword' }));
  });
});

describe('CSRF protection on auth routes', () => {
  it('rejects a mutating request with no CSRF token', async () => {
    const { app } = makeApp();
    const res = await request(app).post('/api/auth/register').send({
      displayName: 'Ada Lovelace',
      email: 'ada@ucl.ac.uk',
      password: PASSWORD,
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('csrf_failed');
  });

  it('rejects a mismatched header token', async () => {
    const { app } = makeApp();
    const csrf = await csrfFor(app);
    const res = await request(app)
      .post('/api/auth/register')
      .set('Cookie', csrf.pair)
      .set('X-CSRF-Token', 'a-different-token-of-equal-length-000000')
      .send({ displayName: 'Ada Lovelace', email: 'ada@ucl.ac.uk', password: PASSWORD });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('csrf_failed');
  });

  it('rejects a foreign Origin even with matching tokens', async () => {
    const { app } = makeApp();
    const csrf = await csrfFor(app);
    const res = await mutate(app, 'post', '/api/auth/register', { csrf, origin: 'https://evil.example' }).send({
      displayName: 'Ada Lovelace',
      email: 'ada@ucl.ac.uk',
      password: PASSWORD,
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('csrf_failed');
  });

  it('accepts an allowlisted Origin with matching tokens', async () => {
    const { app } = makeApp();
    const csrf = await csrfFor(app);
    const res = await mutate(app, 'post', '/api/auth/register', { csrf, origin: 'http://localhost:5173' }).send({
      displayName: 'Ada Lovelace',
      email: 'ada@ucl.ac.uk',
      password: PASSWORD,
    });

    expect(res.status).toBe(201);
  });

  it('rejects logout without a CSRF token', async () => {
    const { app } = makeApp();
    const { session } = await register(app);
    const res = await request(app).post('/api/auth/logout').set('Cookie', session.pair);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('csrf_failed');
    const me = await request(app).get('/api/auth/me').set('Cookie', session.pair);
    expect(me.body.data.user.email).toBe('ada@ucl.ac.uk');
  });
});

describe('auth rate limits', () => {
  it('limits registration to 5 per hour per IP', async () => {
    const { app } = makeApp({ rateLimit: true });
    const csrf = await csrfFor(app);

    for (let index = 0; index < 5; index += 1) {
      const res = await mutate(app, 'post', '/api/auth/register', { csrf }).send({
        displayName: `Student ${index}`,
        email: `student${index}@ucl.ac.uk`,
        password: PASSWORD,
      });
      expect(res.status).toBe(201);
    }

    const blocked = await mutate(app, 'post', '/api/auth/register', { csrf }).send({
      displayName: 'Student 6',
      email: 'student5@ucl.ac.uk',
      password: PASSWORD,
    });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('rate_limited');
  });

  it('limits login to 5 attempts per 15 minutes for one email', async () => {
    const { app } = makeApp({ rateLimit: true });
    const registration = await register(app);
    expect(registration.res.status).toBe(201);
    const csrf = await csrfFor(app);

    for (let index = 0; index < 5; index += 1) {
      const res = await mutate(app, 'post', '/api/auth/login', { csrf }).send({
        email: 'ada@ucl.ac.uk',
        password: 'wrong password attempt',
      });
      expect(res.status).toBe(401);
    }

    const blocked = await mutate(app, 'post', '/api/auth/login', { csrf }).send({
      email: 'ada@ucl.ac.uk',
      password: PASSWORD,
    });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('rate_limited');
  });

  it('limits login to 10 attempts per 15 minutes per IP across different emails', async () => {
    const { app } = makeApp({ rateLimit: true });
    const csrf = await csrfFor(app);

    for (let index = 0; index < 10; index += 1) {
      const res = await mutate(app, 'post', '/api/auth/login', { csrf }).send({
        email: `nobody${index}@ucl.ac.uk`,
        password: 'wrong password attempt',
      });
      expect(res.status).toBe(401);
    }

    const blocked = await mutate(app, 'post', '/api/auth/login', { csrf }).send({
      email: 'someoneelse@ucl.ac.uk',
      password: 'wrong password attempt',
    });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('rate_limited');
  });
});
