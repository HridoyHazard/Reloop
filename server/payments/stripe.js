import Stripe from 'stripe';

/**
 * Recorded-payment fallback used when no Stripe secret key is configured.
 * Orders and exchange requests stay unpaid until an admin records the payment.
 */
export function createRecordedProvider() {
  return {
    mode: 'recorded',
    async createCheckoutSession() {
      return { sessionId: null, url: null };
    },
    async createTradeInCheckoutSession() {
      return { sessionId: null, url: null };
    },
    verifyWebhook() {
      throw new Error('Stripe webhooks are not configured');
    },
  };
}

/**
 * Hosted Stripe Checkout integration. The client is injectable so tests can
 * stub `checkout.sessions.create` and `webhooks.constructEvent` without network.
 *
 * @param {{
 *   secretKey: string,
 *   webhookSecret: string,
 *   stripeClient?: object,
 * }} input
 */
export function createStripeProvider({ secretKey, webhookSecret, stripeClient }) {
  const client = stripeClient ?? new Stripe(secretKey);
  const signingSecret = webhookSecret ?? '';

  return {
    mode: 'stripe',

    async createCheckoutSession({ order, customerEmail, baseUrl }) {
      const session = await client.checkout.sessions.create({
        mode: 'payment',
        customer_email: customerEmail,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'gbp',
              unit_amount: order.amount.totalPence,
              product_data: {
                name: `${order.item.title} (${order.reference})`,
              },
            },
          },
        ],
        metadata: {
          subjectType: 'order',
          subjectId: order.id,
          reference: order.reference,
        },
        success_url: `${baseUrl}/account/purchases?order=${encodeURIComponent(order.id)}`,
        cancel_url: `${baseUrl}/market/${encodeURIComponent(order.listingId)}`,
      });

      return { sessionId: session.id, url: session.url };
    },

    async createTradeInCheckoutSession({ request, customerEmail, baseUrl }) {
      const session = await client.checkout.sessions.create({
        mode: 'payment',
        customer_email: customerEmail,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'gbp',
              unit_amount: request.pricing.payablePence,
              product_data: {
                name: `ReLoop exchange ${request.reference}`,
              },
            },
          },
        ],
        metadata: {
          subjectType: 'tradeIn',
          subjectId: request.id,
          reference: request.reference,
        },
        success_url: `${baseUrl}/account/exchanges/${encodeURIComponent(request.id)}?paid=1`,
        cancel_url: `${baseUrl}/account/exchanges/${encodeURIComponent(request.id)}`,
      });

      return { sessionId: session.id, url: session.url };
    },

    /**
     * @param {{ payload: Buffer | string, signature: string }} input
     */
    verifyWebhook({ payload, signature }) {
      return client.webhooks.constructEvent(payload, signature, signingSecret);
    },
  };
}

/**
 * Picks Stripe when `STRIPE_SECRET_KEY` is present, otherwise the recorded
 * fallback so local development and tests work without Stripe credentials.
 *
 * @param {{ env?: Record<string, string | undefined> }} [options]
 */
export function createPaymentProviderFromEnv({ env = process.env } = {}) {
  const secretKey = typeof env.STRIPE_SECRET_KEY === 'string' ? env.STRIPE_SECRET_KEY.trim() : '';
  if (!secretKey) return createRecordedProvider();

  const webhookSecret =
    typeof env.STRIPE_WEBHOOK_SECRET === 'string' ? env.STRIPE_WEBHOOK_SECRET.trim() : '';
  return createStripeProvider({ secretKey, webhookSecret });
}
