import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { SavedSearchError, createSavedSearchService } from '../domain/saved-searches.js';

function sendError(res, error) {
  const body = { error: { code: error.code, message: error.message } };
  if (error.details) body.error.details = error.details;
  return res.status(error.status).json(body);
}

function route(handler) {
  return async (req, res, next) => {
    try {
      return await handler(req, res);
    } catch (error) {
      if (error instanceof SavedSearchError) return sendError(res, error);
      return next(error);
    }
  };
}

/**
 * Saved-search routes for signed-in buyers, mounted at `/api/saved-searches`.
 *
 * @param {{
 *   repositories: object,
 *   auth: { csrfProtection: Function, requireAuth: Function },
 *   now?: () => Date,
 *   enableRateLimit?: boolean,
 * }} deps
 */
export function createSavedSearchesRouter({
  repositories,
  auth,
  now = () => new Date(),
  enableRateLimit = true,
}) {
  const router = express.Router();
  const service = createSavedSearchService({ repositories, now });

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
            message: 'Too many saved-search requests. Please slow down and try again.',
          },
        },
      }),
    );
  }

  router.get(
    '/',
    route(async (req, res) => {
      const savedSearches = await service.listForUser({ userId: req.user._id });
      return res.json({ data: { savedSearches } });
    }),
  );

  router.post(
    '/',
    route(async (req, res) => {
      const savedSearch = await service.createForUser({
        userId: req.user._id,
        input: req.body ?? {},
      });
      return res.status(201).json({ data: { savedSearch } });
    }),
  );

  router.delete(
    '/:id',
    route(async (req, res) => {
      await service.removeForUser({ id: req.params.id, userId: req.user._id });
      return res.status(204).end();
    }),
  );

  return router;
}
