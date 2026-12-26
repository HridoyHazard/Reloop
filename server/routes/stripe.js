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

        if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
          const session = event.data?.object ?? {};
          const metadata = session.metadata ?? {};
          const subjectType = metadata.subjectType;
          const subjectId = metadata.subjectId;
          const sessionId = typeof session.id === 'string' ? session.id : null;
          const paymentIntentId =
            typeof session.payment_intent === 'string' ? session.payment_intent : null;

          const unpaid = Boolean(session.payment_status) && session.payment_status !== 'paid';
          const hasSubject = typeof subjectId === 'string' && subjectId.length > 0;
          const order =
            subjectType === 'order' && hasSubject
              ? await repositories.orders.findById(subjectId)
              : null;
          const tradeIn =
            subjectType === 'tradeIn' && hasSubject
              ? await repositories.tradeIns.findById(subjectId)
              : null;
          const expectedAmount =
            subjectType === 'order'
              ? order?.amount?.totalPence
              : subjectType === 'tradeIn'
                ? tradeIn?.pricing?.payablePence
                : undefined;
          const amountMismatch =
            typeof expectedAmount === 'number' &&
            (typeof session.amount_total !== 'number' || session.amount_total !== expectedAmount);
          const expectedCurrency =
            subjectType === 'order'
              ? order?.amount?.currency
              : tradeIn?.pricing?.currency;
          const currencyMismatch =
            typeof expectedCurrency === 'string' &&
            (typeof session.currency !== 'string' ||
              session.currency.toLowerCase() !== expectedCurrency.toLowerCase());
          if (unpaid || amountMismatch || currencyMismatch) {
            console.error('Stripe payment not applied', {
              eventId: event.id,
              subjectType,
              subjectId,
              unpaid,
              amountMismatch,
              currencyMismatch,
            });
          } else if (subjectType === 'order' && hasSubject) {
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
              console.error('Stripe payment could not be applied to order', {
                eventId: event.id,
                subjectId,
                code: error.code,
              });
            }
          } else if (subjectType === 'tradeIn' && hasSubject) {
            try {
              await tradeInService.markPaid({
                id: subjectId,
                provider: 'stripe',
                sessionId,
                eventId: event.id,
              });
              handled = true;
            } catch (error) {
              if (!(error instanceof TradeInError)) throw error;
              console.error('Stripe payment could not be applied to exchange', {
                eventId: event.id,
                subjectId,
                code: error.code,
              });
            }
          }
        }

        if (event.type === 'checkout.session.expired') {
          const session = event.data?.object ?? {};
          const meta = session.metadata ?? {};
          if (meta.subjectType === 'order' && typeof meta.subjectId === 'string' && meta.subjectId) {
            try {
              await orderService.rollbackOrder({ id: meta.subjectId });
              handled = true;
            } catch (error) {
              if (!(error instanceof OrderError)) throw error;
            }
          } else if (
            meta.subjectType === 'tradeIn' &&
            typeof meta.subjectId === 'string' &&
            meta.subjectId
          ) {
            try {
              const reset = await tradeInService.resetPendingPayment({
                id: meta.subjectId,
                sessionId: typeof session.id === 'string' ? session.id : null,
              });
              handled = Boolean(reset);
            } catch (error) {
              if (!(error instanceof TradeInError)) throw error;
            }
          }
        }

        try {
          await repositories.webhookEvents.insert({
            eventId: event.id,
            type: typeof event.type === 'string' ? event.type : 'unknown',
            handled,
            receivedAt: now().toISOString(),
          });
        } catch (error) {
          // Two concurrent deliveries can both pass the initial existence
          // check. The unique eventId index makes the loser a safe duplicate.
          if (error?.code === 11000) {
            return res.json({ data: { received: true, duplicate: true } });
          }
          throw error;
        }

        return res.json({ data: { received: true, duplicate: false, handled } });
      } catch (error) {
        return next(error);
      }
    },
  );

  return router;
}
