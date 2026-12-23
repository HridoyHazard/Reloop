import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../app.js';
import { createRepositories } from '../db/index.js';
import { createMemoryDatabase } from '../db/memory.js';
import { MAX_IMAGE_BYTES } from '../images/storage.js';
import { GIF_BUFFER, HEIC_BUFFER, SVG_BUFFER, TINY_JPEG, TINY_PNG, makeWebp } from '../images/test-fixtures.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');
const PASSWORD = 'correct horse battery staple';

let tempDir;
let dataFile;
let uploadDir;
let repositories;
let app;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reloop-images-api-'));
  dataFile = path.join(tempDir, 'bookings.json');
  uploadDir = path.join(tempDir, 'uploads');
  repositories = createRepositories(createMemoryDatabase());
  app = createApp({
    dataFile,
    now: () => NOW,
    rateLimit: false,
    repositories,
    uploadDir,
    allowedOrigins: ['http://localhost:5173'],
  });
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function setCookie(response, name) {
  const cookies = response.headers['set-cookie'] ?? [];
  const header = cookies.find((cookie) => cookie.startsWith(`${name}=`));
  if (!header) return null;
  const pair = header.split(';')[0];
  return { header, pair, value: decodeURIComponent(pair.slice(name.length + 1)) };
}

async function csrfFor(targetApp = app) {
  const res = await request(targetApp).get('/api/auth/me');
  const csrf = setCookie(res, 'reloop_csrf');
  return { pair: csrf.pair, token: csrf.value };
}

async function registerAndSignIn(targetApp, repositories, overrides = {}) {
  const csrf = await csrfFor(targetApp);
  const res = await request(targetApp)
    .post('/api/auth/register')
    .set('Cookie', csrf.pair)
    .set('X-CSRF-Token', csrf.token)
    .send({
      displayName: 'Ada Lovelace',
      email: 'ada@ucl.ac.uk',
      password: PASSWORD,
      ...overrides,
    });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { csrf, session: setCookie(res, 'reloop_session'), user: res.body.data.user };
}

function uploadPhoto({
  csrf,
  session,
  buffer = TINY_PNG,
  filename = 'photo.png',
  contentType = 'image/png',
  purpose = 'listing',
  field = 'image',
  targetApp = app,
}) {
  const req = request(targetApp)
    .post('/api/images')
    .set('Cookie', [csrf?.pair, session?.pair].filter(Boolean).join('; '));
  if (csrf?.token) req.set('X-CSRF-Token', csrf.token);
  if (purpose !== null) req.field('purpose', purpose);
  if (buffer) req.attach(field, buffer, { filename, contentType });
  return req;
}

function binaryParser(res, callback) {
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

async function getImage(id, { session, targetApp = app } = {}) {
  const req = request(targetApp).get(`/api/images/${id}`).buffer(true).parse(binaryParser);
  if (session) req.set('Cookie', session.pair);
  const res = await req;
  if (typeof res.headers['content-type'] === 'string' && res.headers['content-type'].includes('application/json')) {
    res.body = JSON.parse(res.body.toString('utf8'));
  }
  return res;
}

async function storedFiles() {
  if (!fs.existsSync(uploadDir)) return [];
  const files = [];
  for (const shard of fs.readdirSync(uploadDir)) {
    const shardPath = path.join(uploadDir, shard);
    if (!fs.statSync(shardPath).isDirectory()) continue;
    for (const file of fs.readdirSync(shardPath)) {
      files.push(path.join(shardPath, file));
    }
  }
  return files;
}

describe('POST /api/images', () => {
  it('caps uploads at 8 MB per file', () => {
    expect(MAX_IMAGE_BYTES).toBe(8 * 1024 * 1024);
  });

  it('requires authentication before reading the upload', async () => {
    const csrf = await csrfFor();
    const res = await uploadPhoto({ csrf, purpose: 'listing' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
    expect(await storedFiles()).toEqual([]);
  });

  it('rejects a missing CSRF token', async () => {
    const { session } = await registerAndSignIn(app, repositories);
    const res = await request(app)
      .post('/api/images')
      .set('Cookie', session.pair)
      .field('purpose', 'listing')
      .attach('image', TINY_PNG, { filename: 'photo.png', contentType: 'image/png' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('csrf_failed');
    expect(await storedFiles()).toEqual([]);
  });

  it('stores a listing photo and returns its id and dimensions', async () => {
    const { csrf, session } = await registerAndSignIn(app, repositories);
    const res = await uploadPhoto({ csrf, session, purpose: 'listing' });

    expect(res.status).toBe(201);
    expect(res.body.data.image).toMatchObject({
      width: 1,
      height: 1,
      mime: 'image/png',
      bytes: TINY_PNG.length,
      purpose: 'listing',
      visibility: 'public',
    });
    expect(res.body.data.image.id).toEqual(expect.any(String));

    const stored = await repositories.images.findById(res.body.data.image.id);
    expect(stored.filename).toBe(`${stored._id.slice(0, 2)}/${stored._id}.png`);
    const onDisk = path.join(uploadDir, ...stored.filename.split('/'));
    expect(Buffer.compare(fs.readFileSync(onDisk), TINY_PNG)).toBe(0);
  });

  it('accepts a JPEG uploaded with a lying .png filename and image/png type', async () => {
    const { csrf, session } = await registerAndSignIn(app, repositories);
    const res = await uploadPhoto({
      csrf,
      session,
      buffer: TINY_JPEG,
      filename: 'renamed.png',
      contentType: 'image/png',
      purpose: 'listing',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.image).toMatchObject({ mime: 'image/jpeg' });
    const stored = await repositories.images.findById(res.body.data.image.id);
    expect(stored.mime).toBe('image/jpeg');
    expect(stored.filename.endsWith('.jpg')).toBe(true);
    const onDisk = path.join(uploadDir, ...stored.filename.split('/'));
    expect(Buffer.compare(fs.readFileSync(onDisk), TINY_JPEG)).toBe(0);
  });

  it('stores a WebP and a trade-in photo as private', async () => {
    const { csrf, session } = await registerAndSignIn(app, repositories);

    const webp = await uploadPhoto({
      csrf,
      session,
      buffer: makeWebp(6, 4),
      filename: 'part.webp',
      contentType: 'image/webp',
      purpose: 'listing',
    });
    expect(webp.status).toBe(201);
    expect(webp.body.data.image).toMatchObject({ mime: 'image/webp', width: 6, height: 4 });

    const tradein = await uploadPhoto({
      csrf,
      session,
      buffer: TINY_JPEG,
      filename: 'old-phone.jpg',
      contentType: 'image/jpeg',
      purpose: 'tradein',
    });
    expect(tradein.status).toBe(201);
    expect(tradein.body.data.image).toMatchObject({ purpose: 'tradein', visibility: 'private' });
  });

  it('refuses SVG, GIF and HEIC by magic bytes with readable messages', async () => {
    const { csrf, session } = await registerAndSignIn(app, repositories);

    for (const [buffer, filename, contentType, pattern] of [
      [SVG_BUFFER, 'diagram.svg', 'image/svg+xml', /SVG/i],
      [SVG_BUFFER, 'sneaky.png', 'image/png', /SVG/i],
      [GIF_BUFFER, 'anim.gif', 'image/gif', /GIF/i],
      [HEIC_BUFFER, 'photo.heic', 'image/heic', /HEIC/i],
    ]) {
      const res = await uploadPhoto({ csrf, session, buffer, filename, contentType });
      expect(res.status).toBe(422);
      expect(res.body.error.message).toMatch(pattern);
    }

    expect(await repositories.images.count()).toBe(0);
    expect(await storedFiles()).toEqual([]);
  });

  it('refuses a truncated image', async () => {
    const { csrf, session } = await registerAndSignIn(app, repositories);
    const res = await uploadPhoto({
      csrf,
      session,
      buffer: TINY_PNG.subarray(0, 24),
      filename: 'broken.png',
      contentType: 'image/png',
    });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_image');
    expect(await storedFiles()).toEqual([]);
  });

  it('refuses an unknown or missing purpose', async () => {
    const { csrf, session } = await registerAndSignIn(app, repositories);

    const missing = await uploadPhoto({ csrf, session, purpose: null });
    expect(missing.status).toBe(422);
    expect(missing.body.error.code).toBe('invalid_image_purpose');

    const unknown = await uploadPhoto({ csrf, session, purpose: 'avatar' });
    expect(unknown.status).toBe(422);
    expect(unknown.body.error.code).toBe('invalid_image_purpose');
    expect(await storedFiles()).toEqual([]);
  });

  it('returns 422 when no file is attached', async () => {
    const { csrf, session } = await registerAndSignIn(app, repositories);
    const res = await uploadPhoto({ csrf, session, buffer: null, purpose: 'listing' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('missing_image');
  });

  it('returns 422 when two files are sent at once', async () => {
    const { csrf, session } = await registerAndSignIn(app, repositories);
    const res = await request(app)
      .post('/api/images')
      .set('Cookie', [csrf.pair, session.pair].join('; '))
      .set('X-CSRF-Token', csrf.token)
      .field('purpose', 'listing')
      .attach('image', TINY_PNG, { filename: 'one.png', contentType: 'image/png' })
      .attach('image', TINY_PNG, { filename: 'two.png', contentType: 'image/png' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('too_many_files');
    expect(await storedFiles()).toEqual([]);
  });

  it('returns 413 when a file exceeds the configured size cap', async () => {
    const smallApp = createApp({
      dataFile,
      now: () => NOW,
      rateLimit: false,
      repositories,
      uploadDir,
      maxUploadBytes: 64,
    });
    const { csrf, session } = await registerAndSignIn(smallApp, repositories);
    const res = await uploadPhoto({
      csrf,
      session,
      targetApp: smallApp,
      buffer: Buffer.concat([TINY_PNG, Buffer.alloc(128)]),
      filename: 'big.png',
    });

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('file_too_large');
    expect(await storedFiles()).toEqual([]);
  });

  it('limits uploads per user and keeps other users unaffected', async () => {
    const limitedApp = createApp({
      dataFile,
      now: () => NOW,
      rateLimit: true,
      repositories,
      uploadDir,
      uploadLimit: 2,
    });
    const first = await registerAndSignIn(limitedApp, repositories);
    const second = await registerAndSignIn(limitedApp, repositories, {
      email: 'grace@ucl.ac.uk',
      displayName: 'Grace Hopper',
    });

    expect((await uploadPhoto({ csrf: first.csrf, session: first.session, targetApp: limitedApp })).status).toBe(201);
    expect((await uploadPhoto({ csrf: first.csrf, session: first.session, targetApp: limitedApp })).status).toBe(201);
    const blocked = await uploadPhoto({ csrf: first.csrf, session: first.session, targetApp: limitedApp });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('rate_limited');

    const other = await uploadPhoto({ csrf: second.csrf, session: second.session, targetApp: limitedApp });
    expect(other.status).toBe(201);
  });
});

describe('GET /api/images/:id', () => {
  it('serves a public listing photo to anyone with nosniff and immutable caching', async () => {
    const { csrf, session } = await registerAndSignIn(app, repositories);
    const uploaded = await uploadPhoto({ csrf, session, purpose: 'listing' });
    const id = uploaded.body.data.image.id;

    const res = await getImage(id);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^image\/png/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-disposition']).toBe('inline');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(Buffer.compare(res.body, TINY_PNG)).toBe(0);
  });

  it('keeps trade-in photos private to the owner and admins', async () => {
    const owner = await registerAndSignIn(app, repositories);
    const other = await registerAndSignIn(app, repositories, {
      email: 'grace@ucl.ac.uk',
      displayName: 'Grace Hopper',
    });
    const uploaded = await uploadPhoto({ csrf: owner.csrf, session: owner.session, purpose: 'tradein' });
    const id = uploaded.body.data.image.id;

    const anonymous = await getImage(id);
    expect(anonymous.status).toBe(404);
    expect(anonymous.body.error.code).toBe('not_found');

    const stranger = await getImage(id, { session: other.session });
    expect(stranger.status).toBe(404);

    const own = await getImage(id, { session: owner.session });
    expect(own.status).toBe(200);
    expect(own.headers['cache-control']).toBe('private, no-store');
    expect(own.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(own.body, TINY_PNG)).toBe(0);

    const storedOwner = await repositories.users.findOne({ email: 'ada@ucl.ac.uk' });
    await repositories.users.update(storedOwner._id, { role: 'admin' });
    const admin = await getImage(id, { session: owner.session });
    expect(admin.status).toBe(200);
  });

  it('returns 404 for an unknown or malformed image id', async () => {
    expect((await getImage('does-not-exist')).status).toBe(404);
    expect((await getImage('..%2F..%2Fbookings.json')).status).toBe(404);
  });
});

describe('DELETE /api/images/:id', () => {
  it('lets the owner delete an unreferenced image', async () => {
    const owner = await registerAndSignIn(app, repositories);
    const uploaded = await uploadPhoto({ csrf: owner.csrf, session: owner.session, purpose: 'listing' });
    const id = uploaded.body.data.image.id;
    const stored = await repositories.images.findById(id);
    const onDisk = path.join(uploadDir, ...stored.filename.split('/'));

    const res = await request(app)
      .delete(`/api/images/${id}`)
      .set('Cookie', [owner.csrf.pair, owner.session.pair].join('; '))
      .set('X-CSRF-Token', owner.csrf.token);

    expect(res.status).toBe(204);
    expect(await repositories.images.findById(id)).toBeNull();
    expect(fs.existsSync(onDisk)).toBe(false);
    expect((await getImage(id)).status).toBe(404);
  });

  it('hides another user\u2019s image behind 404', async () => {
    const owner = await registerAndSignIn(app, repositories);
    const other = await registerAndSignIn(app, repositories, {
      email: 'grace@ucl.ac.uk',
      displayName: 'Grace Hopper',
    });
    const uploaded = await uploadPhoto({ csrf: owner.csrf, session: owner.session, purpose: 'listing' });
    const id = uploaded.body.data.image.id;

    const res = await request(app)
      .delete(`/api/images/${id}`)
      .set('Cookie', [other.csrf.pair, other.session.pair].join('; '))
      .set('X-CSRF-Token', other.csrf.token);

    expect(res.status).toBe(404);
    expect(await repositories.images.findById(id)).not.toBeNull();
  });

  it('refuses deletion while a listing references the image', async () => {
    const owner = await registerAndSignIn(app, repositories);
    const uploaded = await uploadPhoto({ csrf: owner.csrf, session: owner.session, purpose: 'listing' });
    const id = uploaded.body.data.image.id;
    await repositories.listings.insert({
      sellerId: owner.user.id,
      title: 'Pixel 7 screen',
      imageIds: [id],
      status: 'active',
    });

    const res = await request(app)
      .delete(`/api/images/${id}`)
      .set('Cookie', [owner.csrf.pair, owner.session.pair].join('; '))
      .set('X-CSRF-Token', owner.csrf.token);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('image_in_use');
    expect(await repositories.images.findById(id)).not.toBeNull();
    expect((await getImage(id)).status).toBe(200);
  });
});
