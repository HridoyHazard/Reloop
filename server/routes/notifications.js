import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { NotificationError, createNotificationService } from '../domain/notifications.js';

function sendError(res, error) {
  return res.status(error.status).json({ error: { code: error.code, message: error.message } });
}

function route(handler) {
  return async (req, res, next) => {
    try {
      return await handler(req, res);
    } catch (error) {
      if (error instanceof NotificationError) return sendError(res, error);
      return next(error);
    }
  };
}

function notificationType(value) {
  if (value === undefined || value === null || value === '') return { type: null };
  if (typeof value !== 'string' || !/^[a-z][a-z0-9_]{0,49}$/.test(value.trim())) {
    return { error: 'Choose a valid notification type.' };
  }
  return { type: value.trim() };
}

/**
 * In-app notification routes, mounted at `/api/notifications`.
 *
 * @param {{
 *   repositories: object,
 *   auth: { csrfProtection: Function, requireAuth: Function },
 *   now?: () => Date,
 *   enableRateLimit?: boolean,
 * }} deps
 */
export function createNotificationsRouter({
  repositories,
  auth,
  now = () => new Date(),
  enableRateLimit = true,
}) {
  const router = express.Router();
  const service = createNotificationService({ repositories, now });

  router.use(auth.csrfProtection, auth.requireAuth);

  if (enableRateLimit) {
    router.use(
      rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 300,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        keyGenerator: (req) =>
          req.user?._id ? `user:${req.user._id}` : ipKeyGenerator(req.ip ?? ''),
        message: {
          error: {
            code: 'rate_limited',
            message: 'Too many notification requests. Please slow down and try again.',
          },
        },
      }),
    );
  }

  router.get(
    '/',
    route(async (req, res) => {
      const parsedType = notificationType(req.query.type);
      if (parsedType.error) {
        return res.status(422).json({
          error: {
            code: 'validation_error',
            message: 'Please check the highlighted details and try again.',
            details: [{ field: 'type', message: parsedType.error }],
          },
        });
      }
      const notifications = await service.listForUser({
        userId: req.user._id,
        type: parsedType.type,
      });
      return res.json({ data: { notifications } });
    }),
  );

  router.post(
    '/read-all',
    route(async (req, res) => {
      const parsedType = notificationType(req.body?.type);
      if (parsedType.error) {
        return res.status(422).json({
          error: {
            code: 'validation_error',
            message: 'Please check the highlighted details and try again.',
            details: [{ field: 'type', message: parsedType.error }],
          },
        });
      }
      const updated = await service.markAllRead({
        userId: req.user._id,
        type: parsedType.type,
      });
      return res.json({ data: { updated } });
    }),
  );

  router.post(
    '/:id/read',
    route(async (req, res) => {
      const notification = await service.markRead({
        id: req.params.id,
        userId: req.user._id,
      });
      return res.json({ data: { notification } });
    }),
  );

  return router;
}
