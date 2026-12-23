import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createMemoryDatabase } from '../db/memory.js';
import { createRepositories } from '../db/index.js';
import { createAuthMiddleware } from './middleware.js';
import { CSRF_COOKIE, CSRF_HEADER, createCsrfToken } from './csrf.js';
import { SESSION_COOKIE, createSession } from './sessions.js';
import { parseCookies, serializeCookie } from './cookies.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');

async function setup(users = {}) {
  const repositories = createRepositories(createMemoryDatabase());

  const student = await repositories.users.insert({
    email: 'student@ucl.ac.uk',
    role: 'student',
    status: 'active',
    ...users.student,
  });
  const admin = await repositories.users.insert({
    email: 'admin@relooptech.co.uk',
    role: 'admin',
    status: 'active',
    ...users.admin,
  });
  const suspended = await repositories.users.insert({
    email: 'suspended@ucl.ac.uk',
    role: 'student',
    status: 'suspended',
  });

  const studentSession = await createSession({ sessions: repositories.sessions, userId: student._id, now: () => NOW });
  const adminSession = await createSession({ sessions: repositories.sessions, userId: admin._id, now: () => NOW });
  const suspendedSession = await createSession({ sessions: repositories.sessions, userId: suspended._id, now: () => NOW });

  const auth = createAuthMiddleware({
    repositories,
    now: () => NOW,
    allowedOrigins: ['http://localhost:5173'],
  });

  const app = express();
  app.use(express.json());
  app.use(auth.optionalAuth);

  app.get('/whoami', (req, res) => res.json({ data: { user: req.user ? { id: req.user._id, role: req.user.role } : null } }));
  app.get('/private', auth.requireAuth, (req, res) => res.json({ data: { id: req.user._id } }));
  app.get('/admin', auth.requireAuth, auth.requireAdmin, (req, res) => res.json({ data: { ok: true } }));
  app.post('/mutate', auth.csrfProtection, (req, res) => res.json({ data: { ok: true } }));
  app.post('/mutate-then-auth', auth.csrfProtection, auth.requireAuth, (req, res) => res.json({ data: { ok: true } }));

  return { app, student, admin, suspended, studentSession, adminSession, suspendedSession };
}

function cookieHeader(...pairs) {
  return pairs.map(([name, value]) => `${name}=${value}`).join('; ');
}

describe('cookie helpers', () => {
  it('parses a cookie header and decodes values', () => {
    expect(parseCookies('a=1; b=hello%20world; empty=; malformed')).toEqual({
      a: '1',
      b: 'hello world',
      empty: '',
    });
    expect(parseCookies(undefined)).toEqual({});
  });

  it('serialises HttpOnly, SameSite and Secure attributes', () => {
    const cookie = serializeCookie('reloop_session', 'abc', { maxAgeSeconds: 60, secure: true });

    expect(cookie).toContain('reloop_session=abc');
    expect(cookie).toContain('Max-Age=60');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Secure');
  });

  it('can emit a readable cookie for the CSRF double-submit token', () => {
    const cookie = serializeCookie(CSRF_COOKIE, 'tok', { httpOnly: false });

    expect(cookie).not.toContain('HttpOnly');
  });
});

describe('optionalAuth', () => {
  it('leaves the request anonymous without a cookie', async () => {
    const { app } = await setup();
    const res = await request(app).get('/whoami');

    expect(res.status).toBe(200);
    expect(res.body.data.user).toBeNull();
  });

  it('attaches the user for a live session', async () => {
    const { app, studentSession } = await setup();
    const res = await request(app)
      .get('/whoami')
      .set('Cookie', `${SESSION_COOKIE}=${studentSession.token}`);

    expect(res.body.data.user).toEqual({ id: expect.any(String), role: 'student' });
  });

  it('ignores an unknown token', async () => {
    const { app } = await setup();
    const res = await request(app).get('/whoami').set('Cookie', `${SESSION_COOKIE}=garbage`);

    expect(res.body.data.user).toBeNull();
  });

  it('does not attach a suspended user', async () => {
    const { app, suspendedSession } = await setup();
    const res = await request(app)
      .get('/whoami')
      .set('Cookie', `${SESSION_COOKIE}=${suspendedSession.token}`);

    expect(res.body.data.user).toBeNull();
  });
});

describe('requireAuth and requireAdmin', () => {
  it('returns 401 with a readable message when signed out', async () => {
    const { app } = await setup();
    const res = await request(app).get('/private');

    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject({ code: 'unauthenticated' });
  });

  it('returns 401 for a suspended user', async () => {
    const { app, suspendedSession } = await setup();
    const res = await request(app)
      .get('/private')
      .set('Cookie', `${SESSION_COOKIE}=${suspendedSession.token}`);

    expect(res.status).toBe(401);
  });

  it('allows a signed-in student through requireAuth', async () => {
    const { app, studentSession } = await setup();
    const res = await request(app)
      .get('/private')
      .set('Cookie', `${SESSION_COOKIE}=${studentSession.token}`);

    expect(res.status).toBe(200);
  });

  it('forbids a student from an admin route', async () => {
    const { app, studentSession } = await setup();
    const res = await request(app)
      .get('/admin')
      .set('Cookie', `${SESSION_COOKIE}=${studentSession.token}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toMatchObject({ code: 'forbidden' });
  });

  it('allows an admin through requireAdmin', async () => {
    const { app, adminSession } = await setup();
    const res = await request(app)
      .get('/admin')
      .set('Cookie', `${SESSION_COOKIE}=${adminSession.token}`);

    expect(res.status).toBe(200);
  });
});

describe('csrfProtection', () => {
  it('exempts safe methods', async () => {
    const { app } = await setup();
    const res = await request(app).get('/whoami');

    expect(res.status).toBe(200);
  });

  it('passes when the cookie and header token match', async () => {
    const { app } = await setup();
    const token = createCsrfToken();
    const res = await request(app)
      .post('/mutate')
      .set('Cookie', cookieHeader([CSRF_COOKIE, token]))
      .set(CSRF_HEADER, token)
      .send({});

    expect(res.status).toBe(200);
  });

  it('rejects a missing header', async () => {
    const { app } = await setup();
    const token = createCsrfToken();
    const res = await request(app)
      .post('/mutate')
      .set('Cookie', cookieHeader([CSRF_COOKIE, token]))
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('csrf_failed');
  });

  it('rejects a mismatched token', async () => {
    const { app } = await setup();
    const res = await request(app)
      .post('/mutate')
      .set('Cookie', cookieHeader([CSRF_COOKIE, createCsrfToken()]))
      .set(CSRF_HEADER, createCsrfToken())
      .send({});

    expect(res.status).toBe(403);
  });

  it('rejects a foreign Origin even with matching tokens', async () => {
    const { app } = await setup();
    const token = createCsrfToken();
    const res = await request(app)
      .post('/mutate')
      .set('Origin', 'https://evil.example')
      .set('Cookie', cookieHeader([CSRF_COOKIE, token]))
      .set(CSRF_HEADER, token)
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('csrf_failed');
  });

  it('accepts an allowlisted Origin', async () => {
    const { app } = await setup();
    const token = createCsrfToken();
    const res = await request(app)
      .post('/mutate')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', cookieHeader([CSRF_COOKIE, token]))
      .set(CSRF_HEADER, token)
      .send({});

    expect(res.status).toBe(200);
  });

  it('checks CSRF before authentication so a cross-site POST cannot probe auth state', async () => {
    const { app } = await setup();
    const res = await request(app).post('/mutate-then-auth').send({});

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('csrf_failed');
  });
});
