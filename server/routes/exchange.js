import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import {
  assessmentSchema,
  estimateSchema,
  rejectionSchema,
  tradeInSchema,
} from '../../shared/parts-validation.js';
import { estimateTradeInValue } from '../../shared/valuation.js';
import { TradeInError, createTradeInService } from '../domain/tradeins.js';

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

function sendError(res, error) {
  if (error instanceof TradeInError) {
    const body = { error: { code: error.code, message: error.message } };
    if (error.details) body.error.details = error.details;
    res.status(error.status).json(body);
    return;
  }
  throw error;
}

function publicPart(part) {
  if (!part) return null;
  const { _id, ...rest } = part;
  return { id: _id, ...rest };
}

function checkoutUser(user) {
  return {
    id: user._id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    studentStatus: user.studentStatus,
  };
}

/**
 * Public and student exchange routes, mounted at `/api/exchange`.
 *
 * @param {{
 *   repositories: object,
 *   auth: { csrfProtection: Function, requireAuth: Function },
 *   now?: () => Date,
 *   checkoutTradeIn?: ((input: { request: object, user: object }) => Promise<object>) | null,
 * }} deps
 */
export function createExchangeRouter({
  repositories,
  auth,
  now = () => new Date(),
  checkoutTradeIn = null,
}) {
  const router = express.Router();
  const service = createTradeInService({ repositories, now });
  const { parts } = repositories;

  router.get('/parts', async (req, res, next) => {
    try {
      const filter = { active: true };
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const brand = typeof req.query.brand === 'string' ? req.query.brand.trim() : '';
      if (category) filter.category = category;
      if (brand) filter.brand = brand;

      const rows = await parts.findMany(filter, { sort: { featured: -1 } });
      return res.json({ data: { parts: rows.map(publicPart) } });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/parts/:slug', async (req, res, next) => {
    try {
      const part = await parts.findOne({ slug: req.params.slug, active: true });
      if (!part) {
        return res.status(404).json({
          error: { code: 'not_found', message: "We couldn't find that exchange part." },
        });
      }
      return res.json({ data: { part: publicPart(part) } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/estimates', (req, res) => {
    const parsed = estimateSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(res, parsed.error);

    const result = estimateTradeInValue(parsed.data);
    if (!result) {
      return res.status(422).json({
        error: { code: 'invalid_estimate', message: 'Check the part details and try again.' },
      });
    }
    return res.json({ data: { estimate: { ...result, currency: 'GBP', indicative: true } } });
  });

  router.post('/requests', auth.csrfProtection, auth.requireAuth, async (req, res) => {
    const parsed = tradeInSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(res, parsed.error);

    try {
      const request = await service.createRequest({
        userId: req.user._id,
        input: parsed.data,
      });
      return res.status(201).json({ data: { request } });
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.get('/requests', auth.requireAuth, async (req, res, next) => {
    try {
      const requests = await service.listForUser(req.user._id);
      return res.json({ data: { requests } });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/requests/:id', auth.requireAuth, async (req, res) => {
    try {
      const request = await service.getForUser({ id: req.params.id, user: req.user });
      return res.json({ data: { request } });
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.post('/requests/:id/cancel', auth.csrfProtection, auth.requireAuth, async (req, res) => {
    try {
      await service.cancel({ id: req.params.id, userId: req.user._id });
      return res.status(204).end();
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.post('/requests/:id/checkout', auth.csrfProtection, auth.requireAuth, async (req, res) => {
    try {
      const request = await service.getForUser({ id: req.params.id, user: req.user });
      if (request.userId !== req.user._id) {
        return res.status(404).json({
          error: { code: 'not_found', message: "We couldn't find that exchange request." },
        });
      }
      const paymentStatus = request.payment?.status;
      if (
        request.status !== 'approved' ||
        (paymentStatus !== 'unpaid' && paymentStatus !== 'pending')
      ) {
        return res.status(409).json({
          error: {
            code: 'invalid_transition',
            message: 'This exchange request has no balance to pay right now.',
          },
        });
      }
      if (typeof checkoutTradeIn !== 'function') {
        return res.status(503).json({
          error: {
            code: 'payments_unavailable',
            message: 'Card payments are not configured on this server yet.',
          },
        });
      }

      const result = await checkoutTradeIn({ request, user: checkoutUser(req.user) });
      return res.json({ data: result });
    } catch (error) {
      return sendError(res, error);
    }
  });

  return router;
}

/**
 * Admin exchange routes, mounted at `/api/admin`.
 *
 * @param {{
 *   repositories: object,
 *   auth: { csrfProtection: Function, requireAuth: Function, requireAdmin: Function },
 *   now?: () => Date,
 *   enableRateLimit?: boolean,
 * }} deps
 */
export function createAdminExchangeRouter({
  repositories,
  auth,
  now = () => new Date(),
  enableRateLimit = true,
}) {
  const router = express.Router();
  const service = createTradeInService({ repositories, now });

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

  router.get('/trade-ins', async (req, res, next) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const requests = await service.listAdmin({ status });
      return res.json({ data: { requests } });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/trade-ins/:id', async (req, res) => {
    try {
      const request = await service.getForAdmin({ id: req.params.id, actor: req.user });
      return res.json({ data: { request } });
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.post('/trade-ins/:id/open', async (req, res) => {
    try {
      const request = await service.openForAdmin({ id: req.params.id, actor: req.user });
      return res.json({ data: { request } });
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.post('/trade-ins/:id/assess', async (req, res) => {
    const parsed = assessmentSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(res, parsed.error);

    try {
      const request = await service.approve({
        id: req.params.id,
        actor: req.user,
        assessedValuePence: parsed.data.assessedValuePence,
        notes: parsed.data.notes,
      });
      return res.json({ data: { request } });
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.post('/trade-ins/:id/reject', async (req, res) => {
    const parsed = rejectionSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(res, parsed.error);

    try {
      const request = await service.reject({
        id: req.params.id,
        actor: req.user,
        reason: parsed.data.reason,
      });
      return res.json({ data: { request } });
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.post('/trade-ins/:id/complete', async (req, res) => {
    try {
      const request = await service.complete({ id: req.params.id, actor: req.user });
      return res.json({ data: { request } });
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.post('/trade-ins/:id/mark-paid', async (req, res) => {
    try {
      const request = await service.markPaid({
        id: req.params.id,
        provider: 'recorded',
        sessionId: null,
        actorId: req.user._id,
      });
      return res.json({ data: { request } });
    } catch (error) {
      return sendError(res, error);
    }
  });

  return router;
}
