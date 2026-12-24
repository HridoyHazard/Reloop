import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { AdminUserError, createAdminUserService } from '../domain/admin-users.js';

function sendError(res, error) {
  return res.status(error.status).json({ error: { code: error.code, message: error.message } });
}

function route(handler) {
  return async (req, res, next) => {
    try {
      return await handler(req, res);
    } catch (error) {
      if (error instanceof AdminUserError) return sendError(res, error);
      return next(error);
    }
  };
}

/**
 * Admin account management routes, mounted at `/api/admin`.
 *
 * @param {{
 *   repositories: object,
 *   auth: { csrfProtection: Function, requireAuth: Function, requireAdmin: Function },
 *   now?: () => Date,
 *   enableRateLimit?: boolean,
 * }} deps
 */
export function createAdminUsersRouter({
  repositories,
  auth,
  now = () => new Date(),
  enableRateLimit = true,
}) {
  const router = express.Router();
  const service = createAdminUserService({ repositories, now });

  router.use(auth.csrfProtection, auth.requireAuth, auth.requireAdmin);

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
            message: 'Too many admin requests. Please slow down and try again.',
          },
        },
      }),
    );
  }

  router.get(
    '/users',
    route(async (req, res) => {
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const users = await service.list({ actor: req.user, status, q });
      return res.json({ data: { users } });
    }),
  );

  router.post(
    '/users/:id/suspend',
    route(async (req, res) => {
      const user = await service.suspend({ id: req.params.id, actor: req.user });
      return res.json({ data: { user } });
    }),
  );

  router.post(
    '/users/:id/restore',
    route(async (req, res) => {
      const user = await service.restore({ id: req.params.id, actor: req.user });
      return res.json({ data: { user } });
    }),
  );

  return router;
}
