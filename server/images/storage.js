import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SNIFF_MESSAGES, sniffImage } from './sniff.js';

/** Maximum size of a single uploaded photo. */
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Purpose decides visibility; it is never accepted from storage metadata blindly. */
export const IMAGE_PURPOSE_VISIBILITY = Object.freeze({
  listing: 'public',
  tradein: 'private',
});

/**
 * Domain error for the image pipeline, carrying the HTTP status and stable
 * error code the API envelope should use.
 */
export class ImageError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   */
  constructor(status, code, message) {
    super(message);
    this.name = 'ImageError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Resolves a stored filename inside the upload root and refuses anything that
 * could escape it: absolute paths, drive letters, empty segments, `.` or `..`.
 *
 * @param {string} uploadDir
 * @param {string} filename
 * @returns {string} absolute path inside uploadDir
 */
export function resolveUploadPath(uploadDir, filename) {
  if (typeof uploadDir !== 'string' || !uploadDir.trim()) {
    throw new Error('An upload directory is required');
  }
  if (typeof filename !== 'string' || !filename || filename.includes('\0')) {
    throw new Error('Invalid upload filename');
  }

  const root = path.resolve(uploadDir);
  const normalized = filename.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized) || normalized.includes(':')) {
    throw new Error('Upload filename must be relative to the upload root');
  }

  const segments = normalized.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    throw new Error('Upload filename contains an unsafe path segment');
  }

  const resolved = path.resolve(root, ...segments);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error('Upload filename escapes the upload root');
  }
  return resolved;
}

/**
 * File-system storage for original photo bytes. Files live at
 * `<uploadRoot>/<first-2-of-uuid>/<uuid>.<ext>`.
 *
 * @param {{ uploadDir: string }} input
 */
export function createFileStorage({ uploadDir }) {
  const root = path.resolve(uploadDir);

  return {
    root,

    /**
     * @param {string} filename
     * @returns {string}
     */
    resolve(filename) {
      return resolveUploadPath(root, filename);
    },

    /**
     * Writes bytes exactly as received. Never overwrites an existing file.
     *
     * @param {{ id: string, ext: string, buffer: Buffer }} input
     * @returns {Promise<{ filename: string, absolutePath: string }>}
     */
    async save({ id, ext, buffer }) {
      if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) {
        throw new Error('Invalid image id for storage');
      }
      if (typeof ext !== 'string' || !/^[a-z0-9]+$/i.test(ext)) {
        throw new Error('Invalid image extension for storage');
      }

      const filename = `${id.slice(0, 2)}/${id}.${ext}`;
      const absolutePath = resolveUploadPath(root, filename);
      await fs.mkdir(path.dirname(absolutePath), { recursive: true });
      await fs.writeFile(absolutePath, buffer, { flag: 'wx' });
      return { filename, absolutePath };
    },

    /**
     * Removes a stored file and tidies the shard directory when it is empty.
     *
     * @param {string} filename
     */
    async remove(filename) {
      const absolutePath = resolveUploadPath(root, filename);
      await fs.rm(absolutePath, { force: true });
      const shardDir = path.dirname(absolutePath);
      if (shardDir !== root) {
        try {
          await fs.rmdir(shardDir);
        } catch {
          // Shard still holds other photos, or was already removed.
        }
      }
    },
  };
}

/**
 * Image service: validates bytes, writes originals, records metadata and
 * enforces ownership and reference rules on delete.
 *
 * @param {{
 *   repositories: { images: object, listings?: object, tradeIns?: object, parts?: object },
 *   uploadDir: string,
 *   now?: () => Date,
 *   fileStorage?: ReturnType<typeof createFileStorage>,
 * }} input
 */
export function createImageService({
  repositories,
  uploadDir,
  now = () => new Date(),
  fileStorage = createFileStorage({ uploadDir }),
}) {
  const { images } = repositories;
  const referenceRepos = [repositories.listings, repositories.tradeIns, repositories.parts].filter(Boolean);

  /**
   * @param {object} record
   */
  function publicImage(record) {
    return {
      id: record._id,
      width: record.width,
      height: record.height,
      mime: record.mime,
      bytes: record.bytes,
      purpose: record.purpose,
      visibility: record.visibility,
      createdAt: record.createdAt,
    };
  }

  /**
   * @param {string} imageId
   * @returns {Promise<boolean>}
   */
  async function isReferenced(imageId) {
    for (const repo of referenceRepos) {
      if (await repo.findOne({ imageIds: imageId })) return true;
    }
    return false;
  }

  /**
   * Validates and stores one photo. Throws ImageError for anything the caller
   * can fix; database errors propagate and the just-written file is removed.
   *
   * @param {{ ownerId: string, purpose: string, buffer: Buffer }} input
   */
  async function storeImage({ ownerId, purpose, buffer }) {
    if (typeof ownerId !== 'string' || !ownerId) {
      throw new ImageError(401, 'unauthenticated', 'Sign in to upload photos.');
    }

    const visibility = Object.hasOwn(IMAGE_PURPOSE_VISIBILITY, purpose)
      ? IMAGE_PURPOSE_VISIBILITY[purpose]
      : null;
    if (!visibility) {
      throw new ImageError(
        422,
        'invalid_image_purpose',
        'Choose whether this photo is for a listing or a trade-in.',
      );
    }

    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new ImageError(422, 'missing_image', 'Choose a photo to upload.');
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new ImageError(413, 'file_too_large', 'Photos must be 8 MB or smaller.');
    }

    const sniffed = sniffImage(buffer);
    if (!sniffed.ok) {
      const message = SNIFF_MESSAGES[sniffed.reason] ?? SNIFF_MESSAGES.unsupported;
      const code =
        sniffed.reason === 'empty' || sniffed.reason === 'truncated'
          ? 'invalid_image'
          : 'unsupported_image';
      throw new ImageError(422, code, message);
    }

    const id = crypto.randomUUID();
    const saved = await fileStorage.save({ id, ext: sniffed.ext, buffer });

    const record = {
      _id: id,
      ownerId,
      purpose,
      visibility,
      filename: saved.filename,
      mime: sniffed.mime,
      bytes: buffer.length,
      sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
      width: sniffed.width,
      height: sniffed.height,
      createdAt: now().toISOString(),
    };

    try {
      const inserted = await images.insert(record);
      return publicImage(inserted);
    } catch (error) {
      await fileStorage.remove(saved.filename).catch(() => {});
      throw error;
    }
  }

  /**
   * @param {string} id
   * @returns {Promise<object | null>}
   */
  async function getImage(id) {
    if (typeof id !== 'string' || !id || id.length > 64) return null;
    return images.findById(id);
  }

  /**
   * Deletes an owned, unreferenced photo. Non-owners see 404.
   *
   * @param {{ id: string, userId: string }} input
   */
  async function deleteImage({ id, userId }) {
    const record = await getImage(id);
    if (!record || record.ownerId !== userId) {
      throw new ImageError(404, 'not_found', "We couldn't find that image.");
    }
    if (await isReferenced(record._id)) {
      throw new ImageError(
        409,
        'image_in_use',
        'This photo is used by a listing or exchange request. Remove or replace it there first.',
      );
    }

    await images.delete(record._id);
    await fileStorage.remove(record.filename).catch(() => {});
    return { deleted: true };
  }

  /**
   * @param {object} record
   * @returns {string}
   */
  function resolveFilePath(record) {
    return fileStorage.resolve(record.filename);
  }

  return { storeImage, getImage, deleteImage, resolveFilePath, isReferenced, publicImage };
}
