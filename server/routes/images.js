import fs from 'node:fs';
import express from 'express';
import multer from 'multer';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { ImageError, MAX_IMAGE_BYTES, createImageService } from '../images/storage.js';

const IMAGE_FIELD = 'image';

const NOT_FOUND = {
  error: { code: 'not_found', message: "We couldn't find that image." },
};

function describeSizeLimit(bytes) {
  const megabytes = bytes / (1024 * 1024);
  if (megabytes >= 1 && Number.isInteger(megabytes)) return `${megabytes} MB`;
  return `${bytes} bytes`;
}

/**
 * @param {{
 *   repositories: { images: object } & Record<string, object>,
 *   auth: { csrfProtection: Function, requireAuth: Function },
 *   uploadDir: string,
 *   maxFileBytes?: number,
 *   enableRateLimit?: boolean,
 *   uploadLimit?: number,
 *   now?: () => Date,
 * }} deps
 * @returns {import('express').Router}
 */
export function createImagesRouter({
  repositories,
  auth,
  uploadDir,
  maxFileBytes = MAX_IMAGE_BYTES,
  enableRateLimit = true,
  uploadLimit = 60,
  now = () => new Date(),
}) {
  const router = express.Router();
  const images = createImageService({ repositories, uploadDir, now });
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxFileBytes, files: 1, fields: 5, fieldSize: 1024, parts: 8 },
  });

  function sendImageError(res, error) {
    if (error instanceof ImageError) {
      return res.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
    throw error;
  }

  function parseUpload(req, res, next) {
    upload.single(IMAGE_FIELD)(req, res, (error) => {
      if (!error) return next();

      if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({
            error: {
              code: 'file_too_large',
              message: `Photos must be ${describeSizeLimit(maxFileBytes)} or smaller.`,
            },
          });
        }
        if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
          return res.status(422).json({
            error: {
              code: 'too_many_files',
              message: 'Upload one photo at a time using the image field.',
            },
          });
        }
        return res.status(422).json({
          error: { code: 'invalid_upload', message: 'The photo upload could not be read. Try again.' },
        });
      }

      return res.status(400).json({
        error: { code: 'invalid_upload', message: 'The photo upload could not be read. Try again.' },
      });
    });
  }

  // CSRF first: a mutating request without a matching double-submit token is
  // rejected before any multipart body is read.
  router.use(auth.csrfProtection);

  const uploadGuards = enableRateLimit
    ? [
        rateLimit({
          windowMs: 60 * 60 * 1000,
          limit: uploadLimit,
          standardHeaders: 'draft-7',
          legacyHeaders: false,
          keyGenerator: (req) =>
            req.user?._id ? `user:${req.user._id}` : ipKeyGenerator(req.ip ?? ''),
          message: {
            error: {
              code: 'rate_limited',
              message: 'You have uploaded a lot of photos in the last hour. Wait a little and try again.',
            },
          },
        }),
      ]
    : [];

  router.post('/', auth.requireAuth, ...uploadGuards, parseUpload, async (req, res) => {
    if (!req.file?.buffer) {
      return res.status(422).json({
        error: { code: 'missing_image', message: 'Choose a photo to upload.' },
      });
    }

    const purpose = typeof req.body?.purpose === 'string' ? req.body.purpose.trim() : '';
    try {
      const image = await images.storeImage({
        ownerId: req.user._id,
        purpose,
        buffer: req.file.buffer,
      });
      return res.status(201).json({ data: { image } });
    } catch (error) {
      return sendImageError(res, error);
    }
  });

  router.get('/:id', async (req, res) => {
    const record = await images.getImage(req.params.id);
    if (!record) return res.status(404).json(NOT_FOUND);

    if (record.visibility === 'private') {
      const user = req.user;
      const allowed = Boolean(user) && (user._id === record.ownerId || user.role === 'admin');
      if (!allowed) return res.status(404).json(NOT_FOUND);
    }

    let absolutePath;
    try {
      absolutePath = images.resolveFilePath(record);
    } catch {
      return res.status(404).json(NOT_FOUND);
    }
    if (!fs.existsSync(absolutePath)) return res.status(404).json(NOT_FOUND);

    res.setHeader('Content-Type', record.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader(
      'Cache-Control',
      record.visibility === 'public' ? 'public, max-age=31536000, immutable' : 'private, no-store',
    );

    return res.sendFile(absolutePath, { cacheControl: false, dotfiles: 'deny' }, (error) => {
      if (error && !res.headersSent) res.status(404).json(NOT_FOUND);
    });
  });

  router.delete('/:id', auth.requireAuth, async (req, res) => {
    try {
      await images.deleteImage({ id: req.params.id, userId: req.user._id });
      return res.status(204).end();
    } catch (error) {
      return sendImageError(res, error);
    }
  });

  return router;
}
