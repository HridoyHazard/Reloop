import express from 'express';
import { OrderError, createOrderService } from '../domain/orders.js';
import { TradeInError, createTradeInService } from '../domain/tradeins.js';

/**
 * Stripe webhook receiver, mounted at `/api/stripe` BEFORE the global JSON
 * body parser so signature verification sees the exact raw bytes.
 *
 * @param {{
 *   repositories: object,
 *   paymentProvider: { verifyWebhook?: Function, mode?: string },
 *   now?: () => Date,
 * }} deps
 */
export function createStripeWebhookRouter({
  repositories,
  paymentProvider,
  now = () => new Date(),
}) {
  const router = express.Router();
  const orderService = createOrderService({ repositories, now });
  const tradeInService = createTradeInService({ repositories, now });

  router.post(
    '/webhook',
    express.raw({ type: 'application/json', limit: '1mb' }),
    async (req, res, next) => {
      try {
        if (typeof paymentProvider?.verifyWebhook !== 'function' || paymentProvider.mode === 'recorded') {
          return res.status(503).json({
            error: {
              code: 'payments_unavailable',
              message: 'Card payments are not configured on this server.',
            },
          });
        }

        const signature = req.headers['stripe-signature'];
        if (typeof signature !== 'string' || signature.trim() === '') {
          return res.status(400).json({
            error: { code: 'invalid_signature', message: 'Invalid Stripe webhook signature.' },
          });
        }

        const payload = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(typeof req.body === 'string' ? req.body : '');

        let event;
        try {
          event = paymentProvider.verifyWebhook({ payload, signature });
        } catch {
          return res.status(400).json({
            error: { code: 'invalid_signature', message: 'Invalid Stripe webhook signature.' },
          });
        }

        if (!event || typeof event.id !== 'string' || !event.id) {
          return res.status(400).json({
            error: { code: 'invalid_payload', message: 'Invalid Stripe webhook payload.' },
          });
        }

        const existing = await repositories.webhookEvents.findOne({ eventId: event.id });
        if (existing) {
          return res.json({ data: { received: true, duplicate: true } });
        }

        let handled = false;

        if (event.type === 'checkout.session.completed') {
          const session = event.data?.object ?? {};
          const metadata = session.metadata ?? {};
          const subjectType = metadata.subjectType;
          const subjectId = metadata.subjectId;
          const sessionId = typeof session.id === 'string' ? session.id : null;
          const paymentIntentId =
            typeof session.payment_intent === 'string' ? session.payment_intent : null;

          if (subjectType === 'order' && typeof subjectId === 'string' && subjectId) {
            try {
              await orderService.markPaid({
                id: subjectId,
                provider: 'stripe',
                sessionId,
                paymentIntentId,
                eventId: event.id,
              });
              handled = true;
            } catch (error) {
              if (!(error instanceof OrderError)) throw error;
            }
          } else if (subjectType === 'tradeIn' && typeof subjectId === 'string' && subjectId) {
            try {
              await tradeInService.markPaid({
                id: subjectId,
                provider: 'stripe',
                sessionId,
              });
              handled = true;
            } catch (error) {
              if (!(error instanceof TradeInError)) throw error;
            }
          }
        }

        await repositories.webhookEvents.insert({
          eventId: event.id,
          type: typeof event.type === 'string' ? event.type : 'unknown',
          handled,
          receivedAt: now().toISOString(),
        });

        return res.json({ data: { received: true, duplicate: false, handled } });
      } catch (error) {
        return next(error);
      }
    },
  );

  return router;
}
