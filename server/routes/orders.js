import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { OrderError, createOrderService } from '../domain/orders.js';
import { createRecordedProvider } from '../payments/stripe.js';

function sendOrderError(res, error) {
  const body = { error: { code: error.code, message: error.message } };
  if (error.details) body.error.details = error.details;
  return res.status(error.status).json(body);
}

function route(handler) {
  return async (req, res, next) => {
    try {
      return await handler(req, res);
    } catch (error) {
      if (error instanceof OrderError) return sendOrderError(res, error);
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
 * Buyer and seller order routes, mounted at `/api/orders`.
 *
 * @param {{
 *   repositories: object,
 *   auth: { csrfProtection: Function, requireAuth: Function },
 *   now?: () => Date,
 *   paymentProvider?: object,
 *   publicBaseUrl?: string,
 *   enableRateLimit?: boolean,
 * }} deps
 */
export function createOrdersRouter({
  repositories,
  auth,
  now = () => new Date(),
  paymentProvider = createRecordedProvider(),
  publicBaseUrl = 'http://localhost:8787',
  enableRateLimit = true,
}) {
  const router = express.Router();
  const service = createOrderService({ repositories, now });
  const baseUrl = String(publicBaseUrl || '').replace(/\/+$/, '');

  router.use(auth.csrfProtection);

  if (enableRateLimit) {
    router.use(
      limiter({
        windowMs: 15 * 60 * 1000,
        limit: 300,
        message: 'Too many order requests. Please wait a few minutes and try again.',
      }),
    );
  }

  const writeGuards = enableRateLimit
    ? [
        limiter({
          windowMs: 15 * 60 * 1000,
          limit: 60,
          message: 'Too many order changes. Please wait a few minutes and try again.',
        }),
      ]
    : [];

  router.post(
    '/',
    auth.requireAuth,
    ...writeGuards,
    async (req, res, next) => {
      let order;
      try {
        order = await service.createOrder({
          buyerId: req.user._id,
          input: req.body ?? {},
        });
      } catch (error) {
        if (error instanceof OrderError) return sendOrderError(res, error);
        return next(error);
      }

      if (paymentProvider.mode === 'recorded') {
        return res.status(201).json({
          data: { order, payments: { mode: 'recorded' }, checkoutUrl: null },
        });
      }

      try {
        const session = await paymentProvider.createCheckoutSession({
          order,
          customerEmail: req.user.email,
          baseUrl,
        });
        const updated = await service.attachCheckoutSession({
          id: order.id,
          provider: paymentProvider.mode,
          sessionId: session.sessionId,
        });
        return res.status(201).json({
          data: {
            order: updated,
            payments: { mode: paymentProvider.mode },
            checkoutUrl: session.url,
          },
        });
      } catch {
        await service.rollbackOrder({ id: order.id }).catch(() => {});
        return res.status(500).json({
          error: {
            code: 'internal_error',
            message: 'Something went wrong on our side. Please try again.',
          },
        });
      }
    },
  );

  router.get(
    '/',
    auth.requireAuth,
    route(async (req, res) => {
      const role = req.query.role === 'seller' ? 'seller' : 'buyer';
      const orders = await service.listForUser({ actor: req.user, role });
      return res.json({ data: { orders } });
    }),
  );

  router.get(
    '/:id',
    auth.requireAuth,
    route(async (req, res) => {
      const order = await service.getForUser({ id: req.params.id, actor: req.user });
      return res.json({ data: { order } });
    }),
  );

  router.post(
    '/:id/received',
    auth.requireAuth,
    ...writeGuards,
    route(async (req, res) => {
      const order = await service.confirmReceipt({ id: req.params.id, actor: req.user });
      return res.json({ data: { order } });
    }),
  );

  router.post(
    '/:id/cancel',
    auth.requireAuth,
    ...writeGuards,
    route(async (req, res) => {
      const order = await service.cancel({ id: req.params.id, actor: req.user });
      return res.json({ data: { order } });
    }),
  );

  return router;
}

/**
 * Admin order monitoring and recorded-payment routes, mounted at `/api/admin`.
 *
 * @param {{
 *   repositories: object,
 *   auth: { csrfProtection: Function, requireAuth: Function, requireAdmin: Function },
 *   now?: () => Date,
 *   enableRateLimit?: boolean,
 * }} deps
 */
export function createAdminOrdersRouter({
  repositories,
  auth,
  now = () => new Date(),
  enableRateLimit = true,
}) {
  const router = express.Router();
  const service = createOrderService({ repositories, now });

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
    '/orders',
    route(async (req, res) => {
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const orders = await service.listAdmin({ actor: req.user, status });
      return res.json({ data: { orders } });
    }),
  );

  router.post(
    '/orders/:id/mark-paid',
    route(async (req, res) => {
      const note =
        req.body && typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 500) : '';
      const order = await service.markPaid({
        id: req.params.id,
        provider: 'recorded',
        sessionId: null,
        paymentIntentId: null,
        eventId: null,
        actorId: req.user._id,
        note,
      });
      return res.json({ data: { order } });
    }),
  );

  return router;
}
