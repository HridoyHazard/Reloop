import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { createAccountService } from '../domain/account.js';

function route(handler) {
  return async (req, res, next) => {
    try {
      return await handler(req, res);
    } catch (error) {
      return next(error);
    }
  };
}

/**
 * Account dashboard routes, mounted at `/api/account`.
 *
 * @param {{
 *   repositories: object,
 *   auth: { csrfProtection: Function, requireAuth: Function },
 *   enableRateLimit?: boolean,
 * }} deps
 */
export function createAccountRouter({ repositories, auth, enableRateLimit = true }) {
  const router = express.Router();
  const service = createAccountService({ repositories });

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
            message: 'Too many account requests. Please slow down and try again.',
          },
        },
      }),
    );
  }

  router.get(
    '/summary',
    route(async (req, res) => {
      const summary = await service.getSummary({ userId: req.user._id });
      return res.json({ data: { summary } });
    }),
  );

  router.get(
    '/payments',
    route(async (req, res) => {
      const payments = await service.listPayments({ userId: req.user._id });
      return res.json({ data: { payments } });
    }),
  );

  return router;
}
