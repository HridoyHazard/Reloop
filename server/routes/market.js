import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import {
  listingRemovalSchema,
  reportResolutionSchema,
} from '../../shared/parts-validation.js';
import { ListingError, createListingService } from '../domain/listings.js';

function validationError(res, error) {
  return res.status(422).json({
    error: {
      code: 'validation_error',
      message: 'Please check the highlighted details and try again.',
      details: error.issues.map((issue) => ({
        field: issue.path.join('.') || 'form',
        message: issue.message,
      })),
    },
  });
}

function sendListingError(res, error) {
  const body = { error: { code: error.code, message: error.message } };
  if (error.details) body.error.details = error.details;
  return res.status(error.status).json(body);
}

function route(handler) {
  return async (req, res, next) => {
    try {
      return await handler(req, res);
    } catch (error) {
      if (error instanceof ListingError) return sendListingError(res, error);
      return next(error);
    }
  };
}

function limiter({ windowMs, limit, message }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) =>
      req.user?._id ? `user:${req.user._id}` : ipKeyGenerator(req.ip ?? ''),
    message: { error: { code: 'rate_limited', message } },
  });
}

/**
 * Public and seller marketplace routes, mounted at `/api/market`.
 *
 * @param {{
 *   repositories: object,
 *   auth: { csrfProtection: Function, requireAuth: Function },
 *   now?: () => Date,
 *   enableRateLimit?: boolean,
 * }} deps
 */
export function createMarketRouter({
  repositories,
  auth,
  now = () => new Date(),
  enableRateLimit = true,
}) {
  const router = express.Router();
  const service = createListingService({ repositories, now });

  if (enableRateLimit) {
    router.use(
      limiter({
        windowMs: 15 * 60 * 1000,
        limit: 600,
        message: 'Too many marketplace requests. Please slow down and try again.',
      }),
    );
  }

  // Safe methods pass straight through; every mutation needs the double-submit token.
  router.use(auth.csrfProtection);

  const writeGuards = enableRateLimit
    ? [
        limiter({
          windowMs: 15 * 60 * 1000,
          limit: 60,
          message: 'Too many listing changes. Please wait a few minutes and try again.',
        }),
      ]
    : [];

  router.get(
    '/listings',
    route(async (req, res) => {
      const { listings, meta } = await service.listListings({ query: req.query });
      return res.json({ data: { listings }, meta });
    }),
  );

  router.get(
    '/listings/mine',
    auth.requireAuth,
    route(async (req, res) => {
      const listings = await service.listMine({ userId: req.user._id });
      return res.json({ data: { listings } });
    }),
  );

  router.get(
    '/listings/:id',
    route(async (req, res) => {
      const listing = await service.getListing({ id: req.params.id });
      return res.json({ data: { listing } });
    }),
  );

  router.get(
    '/filters',
    route(async (_req, res) => {
      const facets = await service.getFacets();
      return res.json({ data: facets });
    }),
  );

  router.post(
    '/listings',
    auth.requireAuth,
    ...writeGuards,
    route(async (req, res) => {
      const listing = await service.createListing({
        userId: req.user._id,
        input: req.body ?? {},
      });
      return res.status(201).json({ data: { listing } });
    }),
  );

  router.patch(
    '/listings/:id',
    auth.requireAuth,
    ...writeGuards,
    route(async (req, res) => {
      const listing = await service.updateListing({
        id: req.params.id,
        userId: req.user._id,
        input: req.body ?? {},
      });
      return res.json({ data: { listing } });
    }),
  );

  router.delete(
    '/listings/:id',
    auth.requireAuth,
    ...writeGuards,
    route(async (req, res) => {
      await service.removeListing({ id: req.params.id, userId: req.user._id });
      return res.status(204).end();
    }),
  );

  router.post(
    '/listings/:id/report',
    auth.requireAuth,
    ...writeGuards,
    route(async (req, res) => {
      const report = await service.createReport({
        listingId: req.params.id,
        userId: req.user._id,
        input: req.body ?? {},
      });
      return res.status(201).json({ data: { report } });
    }),
  );

  return router;
}

/**
 * Admin marketplace moderation routes, mounted at `/api/admin` alongside the
 * trade-in admin router.
 *
 * @param {{
 *   repositories: object,
 *   auth: { csrfProtection: Function, requireAuth: Function, requireAdmin: Function },
 *   now?: () => Date,
 *   enableRateLimit?: boolean,
 * }} deps
 */
export function createAdminMarketRouter({
  repositories,
  auth,
  now = () => new Date(),
  enableRateLimit = true,
}) {
  const router = express.Router();
  const service = createListingService({ repositories, now });

  router.use(auth.csrfProtection, auth.requireAuth, auth.requireAdmin);

  if (enableRateLimit) {
    router.use(
      limiter({
        windowMs: 15 * 60 * 1000,
        limit: 300,
        message: 'Too many admin requests. Please slow down and try again.',
      }),
    );
  }

  router.get(
    '/listings',
    route(async (req, res) => {
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const listings = await service.listAdmin({ actor: req.user, status });
      return res.json({ data: { listings } });
    }),
  );

  router.post(
    '/listings/:id/remove',
    route(async (req, res) => {
      const parsed = listingRemovalSchema.safeParse(req.body ?? {});
      if (!parsed.success) return validationError(res, parsed.error);
      const listing = await service.adminRemove({
        id: req.params.id,
        actor: req.user,
        reason: parsed.data.reason,
      });
      return res.json({ data: { listing } });
    }),
  );

  router.post(
    '/listings/:id/restore',
    route(async (req, res) => {
      const listing = await service.adminRestore({ id: req.params.id, actor: req.user });
      return res.json({ data: { listing } });
    }),
  );

  router.get(
    '/reports',
    route(async (req, res) => {
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const reports = await service.listReports({ actor: req.user, status });
      return res.json({ data: { reports } });
    }),
  );

  router.post(
    '/reports/:id/resolve',
    route(async (req, res) => {
      const parsed = reportResolutionSchema.safeParse(req.body ?? {});
      if (!parsed.success) return validationError(res, parsed.error);
      const report = await service.resolveReport({
        id: req.params.id,
        actor: req.user,
        input: parsed.data,
      });
      return res.json({ data: { report } });
    }),
  );

  router.get(
    '/audit',
    route(async (_req, res) => {
      const rows = await repositories.auditLog.findMany({}, { sort: { at: -1 }, limit: 200 });
      const entries = rows.map(({ _id, ...rest }) => ({ id: _id, ...rest }));
      return res.json({ data: { entries } });
    }),
  );

  return router;
}
