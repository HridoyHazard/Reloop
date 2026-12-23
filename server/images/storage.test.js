import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRepositories } from '../db/index.js';
import { createMemoryDatabase } from '../db/memory.js';
import { createImageService, createFileStorage, resolveUploadPath } from './storage.js';
import { TINY_JPEG, TINY_PNG } from './test-fixtures.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');

let tempDir;
let uploadDir;
let repositories;
let service;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reloop-images-'));
  uploadDir = path.join(tempDir, 'uploads');
  repositories = createRepositories(createMemoryDatabase());
  service = createImageService({ repositories, uploadDir, now: () => NOW });
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('resolveUploadPath', () => {
  it('resolves a sharded relative filename inside the upload root', () => {
    const resolved = resolveUploadPath(uploadDir, 'ab/abcdef.png');

    expect(resolved.startsWith(path.resolve(uploadDir) + path.sep)).toBe(true);
    expect(resolved.endsWith(path.join('ab', 'abcdef.png'))).toBe(true);
  });

  it.each([
    '../escape.png',
    '..\\escape.png',
    'ab/../../escape.png',
    '/etc/passwd',
    'C:\\Windows\\win.ini',
    '',
    'ab//c.png',
    './ab.png',
  ])('refuses a filename escaping or malformed inside the root: %s', (filename) => {
    expect(() => resolveUploadPath(uploadDir, filename)).toThrow();
  });
});

describe('image storage service', () => {
  it('writes a listing photo under a sharded UUID path with byte-identical content and records metadata', async () => {
    const image = await service.storeImage({
      ownerId: 'user-1',
      purpose: 'listing',
      buffer: TINY_PNG,
    });

    expect(image.id).toEqual(expect.stringMatching(/^[0-9a-f-]{36}$/));
    expect(image).toMatchObject({
      width: 1,
      height: 1,
      mime: 'image/png',
      bytes: TINY_PNG.length,
      purpose: 'listing',
      visibility: 'public',
      createdAt: NOW.toISOString(),
    });
    expect(image).not.toHaveProperty('filename');
    expect(image).not.toHaveProperty('sha256');

    const stored = await repositories.images.findById(image.id);
    expect(stored.filename).toBe(`${image.id.slice(0, 2)}/${image.id}.png`);
    const onDisk = path.join(uploadDir, image.id.slice(0, 2), `${image.id}.png`);
    expect(fs.existsSync(onDisk)).toBe(true);
    expect(Buffer.compare(fs.readFileSync(onDisk), TINY_PNG)).toBe(0);
    expect(stored).toMatchObject({
      _id: image.id,
      ownerId: 'user-1',
      purpose: 'listing',
      visibility: 'public',
      mime: 'image/png',
      bytes: TINY_PNG.length,
      sha256: crypto.createHash('sha256').update(TINY_PNG).digest('hex'),
      width: 1,
      height: 1,
      createdAt: NOW.toISOString(),
    });
  });

  it('stores a trade-in photo privately and keeps JPEG bytes untouched even when declared otherwise', async () => {
    const image = await service.storeImage({
      ownerId: 'user-1',
      purpose: 'tradein',
      buffer: TINY_JPEG,
    });

    expect(image).toMatchObject({
      mime: 'image/jpeg',
      purpose: 'tradein',
      visibility: 'private',
      width: 1,
      height: 1,
    });
    const stored = await repositories.images.findById(image.id);
    expect(stored.filename.endsWith('.jpg')).toBe(true);
    const onDisk = path.join(uploadDir, ...stored.filename.split('/'));
    expect(Buffer.compare(fs.readFileSync(onDisk), TINY_JPEG)).toBe(0);
  });

  it('stores two uploads of the same bytes as two separate images', async () => {
    const first = await service.storeImage({ ownerId: 'user-1', purpose: 'listing', buffer: TINY_PNG });
    const second = await service.storeImage({ ownerId: 'user-1', purpose: 'listing', buffer: TINY_PNG });

    expect(first.id).not.toBe(second.id);
    expect(await repositories.images.count()).toBe(2);
  });

  it('rejects an unsupported type, a truncated file and an unknown purpose without writing anything', async () => {
    await expect(
      service.storeImage({ ownerId: 'user-1', purpose: 'listing', buffer: Buffer.from('plain text, not a photo at all') }),
    ).rejects.toMatchObject({ status: 422, code: 'unsupported_image' });

    await expect(
      service.storeImage({ ownerId: 'user-1', purpose: 'listing', buffer: TINY_PNG.subarray(0, 20) }),
    ).rejects.toMatchObject({ status: 422, code: 'invalid_image' });

    await expect(
      service.storeImage({ ownerId: 'user-1', purpose: 'avatar', buffer: TINY_PNG }),
    ).rejects.toMatchObject({ status: 422, code: 'invalid_image_purpose' });

    expect(await repositories.images.count()).toBe(0);
    expect(fs.existsSync(uploadDir) ? fs.readdirSync(uploadDir) : []).toEqual([]);
  });

  it('removes the metadata row when the database insert fails', async () => {
    const failing = {
      ...repositories,
      images: {
        ...repositories.images,
        async insert() {
          throw new Error('simulated database failure');
        },
      },
    };
    const failingService = createImageService({ repositories: failing, uploadDir, now: () => NOW });

    await expect(
      failingService.storeImage({ ownerId: 'user-1', purpose: 'listing', buffer: TINY_PNG }),
    ).rejects.toThrow('simulated database failure');

    const entries = fs.existsSync(uploadDir) ? fs.readdirSync(uploadDir) : [];
    expect(entries).toEqual([]);
  });

  it('deletes an unreferenced image owned by the user', async () => {
    const image = await service.storeImage({ ownerId: 'user-1', purpose: 'listing', buffer: TINY_PNG });
    const stored = await repositories.images.findById(image.id);
    const onDisk = path.join(uploadDir, ...stored.filename.split('/'));

    await service.deleteImage({ id: image.id, userId: 'user-1' });

    expect(await repositories.images.findById(image.id)).toBeNull();
    expect(fs.existsSync(onDisk)).toBe(false);
  });

  it('refuses deletion by anyone other than the owner, as not found', async () => {
    const image = await service.storeImage({ ownerId: 'user-1', purpose: 'listing', buffer: TINY_PNG });

    await expect(service.deleteImage({ id: image.id, userId: 'user-2' })).rejects.toMatchObject({
      status: 404,
      code: 'not_found',
    });
    expect(await repositories.images.findById(image.id)).not.toBeNull();
  });

  it('refuses deletion while a listing or trade-in references the image', async () => {
    const listingImage = await service.storeImage({ ownerId: 'user-1', purpose: 'listing', buffer: TINY_PNG });
    await repositories.listings.insert({
      sellerId: 'user-1',
      title: 'Pixel 7 screen',
      imageIds: [listingImage.id],
      status: 'active',
    });

    await expect(
      service.deleteImage({ id: listingImage.id, userId: 'user-1' }),
    ).rejects.toMatchObject({ status: 409, code: 'image_in_use' });
    expect(await repositories.images.findById(listingImage.id)).not.toBeNull();

    const tradeInImage = await service.storeImage({ ownerId: 'user-1', purpose: 'tradein', buffer: TINY_JPEG });
    await repositories.tradeIns.insert({
      userId: 'user-1',
      imageIds: [tradeInImage.id],
      status: 'pending',
    });

    await expect(
      service.deleteImage({ id: tradeInImage.id, userId: 'user-1' }),
    ).rejects.toMatchObject({ status: 409, code: 'image_in_use' });
  });
});

describe('createFileStorage', () => {
  it('resolves stored filenames and keeps them inside the root', async () => {
    const storage = createFileStorage({ uploadDir });
    const id = 'abcdef12-3456-4789-8abc-def012345678';
    const saved = await storage.save({ id, ext: 'png', buffer: TINY_PNG });

    expect(saved.filename).toBe(`${id.slice(0, 2)}/${id}.png`);
    expect(storage.resolve(saved.filename)).toBe(saved.absolutePath);
    expect(() => storage.resolve('../../outside.png')).toThrow();
  });
});
