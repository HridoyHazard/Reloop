import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { calculateQuote, getRepair, isStudentEmail } from '../shared/pricing.js';
import { bookingSchema, lookupSchema } from '../shared/validation.js';
import { getAvailability, METHOD_RULES, validateBookingSlot } from './availability.js';
import { createAuthMiddleware } from './auth/middleware.js';
import { createMemoryDatabase, createRepositories } from './db/index.js';
import { MAX_IMAGE_BYTES } from './images/storage.js';
import { createAccountRouter } from './routes/account.js';
import { createAdminUsersRouter } from './routes/admin-users.js';
import { createAuthRouter } from './routes/auth.js';
import { createAdminExchangeRouter, createExchangeRouter } from './routes/exchange.js';
import { createImagesRouter } from './routes/images.js';
import { createAdminMarketRouter, createMarketRouter } from './routes/market.js';
import { createAdminOrdersRouter, createOrdersRouter } from './routes/orders.js';
import { createNotificationsRouter } from './routes/notifications.js';
import { createSavedSearchesRouter } from './routes/saved-searches.js';
import { createStripeWebhookRouter } from './routes/stripe.js';
import { createRecordedProvider } from './payments/stripe.js';
import { createStore } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../shared/catalog.json'), 'utf8'));
const defaultDataFile = path.join(__dirname, 'data/bookings.json');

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

function notFound(res) {
  return res.status(404).json({
    error: {
      code: 'not_found',
      message: "We couldn't find a booking with those details. Check your reference and email and try again.",
    },
  });
}

function roundOne(value) {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function createReference(store) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const reference = `RL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    if (!store.find(reference)) return reference;
  }
  throw new Error('Unable to allocate a unique booking reference');
}

function defaultAllowedOrigins() {
  const origins = new Set(['http://localhost:5173', 'http://localhost:8787']);
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  if (configured) origins.add(configured.replace(/\/+$/, ''));
  return [...origins];
}

export function createApp({
  dataFile = defaultDataFile,
  now = () => new Date(),
  rateLimit: enableRateLimit = true,
  staticDir,
  repositories = createRepositories(createMemoryDatabase()),
  secureCookies = false,
  allowedOrigins = defaultAllowedOrigins(),
  uploadDir = process.env.UPLOAD_DIR?.trim() || path.join(__dirname, 'uploads'),
  maxUploadBytes = MAX_IMAGE_BYTES,
  uploadLimit = 60,
  checkoutTradeIn = null,
  paymentProvider = createRecordedProvider(),
  publicBaseUrl = process.env.PUBLIC_BASE_URL?.trim() || 'http://localhost:8787',
} = {}) {
  const app = express();
  const store = createStore(dataFile);
  const auth = createAuthMiddleware({ repositories, now, allowedOrigins });
  const baseUrl = String(publicBaseUrl || '').replace(/\/+$/, '');

  const resolvedCheckoutTradeIn =
    checkoutTradeIn ??
    (async ({ request, user }) => {
      if (paymentProvider.mode === 'recorded') {
        return { payments: { mode: 'recorded' }, checkoutUrl: null };
      }

      const session = await paymentProvider.createTradeInCheckoutSession({
        request,
        customerEmail: request.contact?.email ?? user.email,
        baseUrl,
      });
      await repositories.tradeIns.update(request.id, {
        payment: {
          status: 'pending',
          provider: paymentProvider.mode,
          sessionId: session.sessionId,
          paidAt: null,
        },
        updatedAt: now().toISOString(),
      });
      return { payments: { mode: paymentProvider.mode }, checkoutUrl: session.url };
    });

  app.disable('x-powered-by');
  // API responses can contain account, order and booking details. Keep them
  // out of browser and intermediary caches unless a route explicitly overrides
  // this (the image route sets its own public/private policy).
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use((_req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    );
    next();
  });
  // Set TRUST_PROXY (e.g. 1) when deployed behind a reverse proxy, so rate limits see real client IPs.
  const trustProxy = process.env.TRUST_PROXY?.trim();
  if (trustProxy) {
    app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy === 'true' ? true : trustProxy);
  }
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          fontSrc: ["'self'", 'data:'],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          imgSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          scriptSrc: ["'self'"],
          scriptSrcAttr: ["'none'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          connectSrc: ["'self'"],
          upgradeInsecureRequests: null,
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );
  // Stripe needs the untouched raw body for signature verification.
  app.use(
    '/api/stripe',
    createStripeWebhookRouter({ repositories, paymentProvider, now }),
  );
  app.use(express.json({ limit: '32kb' }));

  if (enableRateLimit) {
    app.use(
      '/api/bookings',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 200,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: {
          error: {
            code: 'rate_limited',
            message: 'Too many booking requests. Please wait a few minutes and try again.',
          },
        },
      }),
    );
  }

  app.use('/api', auth.optionalAuth);
  app.use(
    '/api/auth',
    createAuthRouter({ repositories, auth, now, secureCookies, enableRateLimit }),
  );
  app.use(
    '/api/images',
    createImagesRouter({
      repositories,
      auth,
      uploadDir,
      maxFileBytes: maxUploadBytes,
      enableRateLimit,
      uploadLimit,
      now,
    }),
  );
  app.use(
    '/api/exchange',
    createExchangeRouter({
      repositories,
      auth,
      now,
      checkoutTradeIn: resolvedCheckoutTradeIn,
    }),
  );
  app.use(
    '/api/admin',
    createAdminExchangeRouter({ repositories, auth, now, enableRateLimit }),
  );
  app.use(
    '/api/orders',
    createOrdersRouter({
      repositories,
      auth,
      now,
      paymentProvider,
      publicBaseUrl: baseUrl,
      enableRateLimit,
    }),
  );
  app.use(
    '/api/admin',
    createAdminOrdersRouter({ repositories, auth, now, enableRateLimit }),
  );
  app.use(
    '/api/saved-searches',
    createSavedSearchesRouter({ repositories, auth, now, enableRateLimit }),
  );
  app.use(
    '/api/notifications',
    createNotificationsRouter({ repositories, auth, now, enableRateLimit }),
  );
  app.use(
    '/api/account',
    createAccountRouter({ repositories, auth, enableRateLimit }),
  );
  app.use(
    '/api/market',
    createMarketRouter({ repositories, auth, now, enableRateLimit }),
  );
  app.use(
    '/api/admin',
    createAdminMarketRouter({ repositories, auth, now, enableRateLimit }),
  );
  app.use(
    '/api/admin',
    createAdminUsersRouter({ repositories, auth, now, enableRateLimit }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ data: { status: 'ok' } });
  });

  app.get('/api/availability', (req, res) => {
    const method = typeof req.query.method === 'string' ? req.query.method : 'studio';
    if (!METHOD_RULES[method]) {
      return res.status(400).json({
        error: {
          code: 'invalid_method',
          message: 'Choose studio, popup or postal availability.',
        },
      });
    }

    const availability = getAvailability({
      method,
      bookings: store.list(),
      now: now(),
      catalog,
    });
    return res.json({ data: availability });
  });

  app.post('/api/bookings', (req, res) => {
    const parsed = bookingSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);

    const data = parsed.data;
    const quote = calculateQuote(catalog, data.repairId, data.isStudent);
    const repair = getRepair(catalog, data.repairId);
    if (!quote || !repair) {
      return res.status(422).json({
        error: {
          code: 'invalid_repair',
          message: "That repair isn't in our price list. Choose another repair and try again.",
        },
      });
    }

    const slotCheck = validateBookingSlot({
      method: data.method,
      date: data.date,
      slot: data.slot,
      bookings: store.list(),
      now: now(),
    });
    if (!slotCheck.ok) {
      return res.status(slotCheck.status).json({
        error: { code: slotCheck.code, message: slotCheck.message },
      });
    }

    const methodInfo = catalog.methods.find((method) => method.id === data.method);
    const studentDiscountStatus = !data.isStudent
      ? 'not-student'
      : isStudentEmail(data.email)
        ? 'verified'
        : 'pending-id-check';

    const booking = {
      reference: createReference(store),
      status: 'confirmed',
      repairId: repair.id,
      repairName: repair.name,
      category: repair.category,
      duration: repair.duration,
      quote,
      method: data.method,
      methodLabel: methodInfo?.name ?? data.method,
      date: data.date,
      slot: data.slot,
      customer: {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email.toLowerCase(),
        phone: data.phone,
      },
      device: {
        brand: data.brand,
        model: data.model,
        notes: data.notes,
      },
      address:
        data.method === 'postal'
          ? { addressLine: data.addressLine, postcode: data.postcode.toUpperCase() }
          : null,
      studentDiscountStatus,
      createdAt: now().toISOString(),
      cancelledAt: null,
    };

    store.add(booking);
    return res.status(201).json({ data: booking });
  });

  app.post('/api/bookings/lookup', (req, res) => {
    const parsed = lookupSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);

    const reference = parsed.data.reference.toUpperCase();
    const email = parsed.data.email.toLowerCase();
    const booking = store.find(reference);

    if (!booking || booking.customer.email.toLowerCase() !== email) {
      return notFound(res);
    }
    return res.json({ data: booking });
  });

  app.post('/api/bookings/:reference/cancel', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) {
      return res.status(422).json({
        error: {
          code: 'validation_error',
          message: 'Enter the email you booked with.',
          details: [{ field: 'email', message: 'Enter the email you booked with' }],
        },
      });
    }

    const reference = String(req.params.reference || '').toUpperCase();
    const booking = store.find(reference);
    if (!booking || booking.customer.email.toLowerCase() !== email) {
      return notFound(res);
    }
    if (booking.status === 'cancelled') {
      return res.status(409).json({
        error: {
          code: 'already_cancelled',
          message: 'This booking has already been cancelled.',
        },
      });
    }

    const updated = store.update(reference, {
      status: 'cancelled',
      cancelledAt: now().toISOString(),
    });
    return res.json({ data: updated });
  });

  app.get('/api/stats', (_req, res) => {
    const active = store.list().filter((booking) => booking.status === 'confirmed').length;
    const planned = catalog.plannedRepairs;
    const assumptions = catalog.impactAssumptions;

    res.json({
      data: {
        activeBookings: active,
        plannedRepairs: planned,
        progressPercent: Math.min(100, roundOne((active / planned) * 100)),
        impact: {
          logged: {
            ewasteKg: roundOne(active * assumptions.ewasteKgPerRepair),
            co2eKg: roundOne(active * assumptions.co2eKgPerRepair),
          },
          yearOneTarget: {
            ewasteKg: roundOne(planned * assumptions.ewasteKgPerRepair),
            co2eKg: roundOne(planned * assumptions.co2eKgPerRepair),
          },
          assumptions,
        },
      },
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: { code: 'not_found', message: 'That API endpoint does not exist.' },
    });
  });

  if (staticDir && fs.existsSync(path.join(staticDir, 'index.html'))) {
    app.use(
      express.static(staticDir, {
        index: false,
        etag: true,
        setHeaders(res, filePath) {
          const relative = path.relative(staticDir, filePath).replace(/\\/g, '/');
          res.setHeader(
            'Cache-Control',
            relative.startsWith('assets/')
              ? 'public, max-age=31536000, immutable'
              : 'public, max-age=86400',
          );
        },
      }),
    );
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.setHeader('Cache-Control', 'no-cache');
        return res.sendFile(path.join(staticDir, 'index.html'));
      }
      return next();
    });
  }

  app.use((error, _req, res, _next) => {
    if (error?.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: { code: 'invalid_json', message: 'The request body must be valid JSON.' },
      });
    }
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({
        error: { code: 'payload_too_large', message: 'The request body is too large.' },
      });
    }
    console.error('Unexpected API error:', error?.message ?? 'unknown error');
    return res.status(500).json({
      error: { code: 'internal_error', message: 'Something went wrong on our side. Please try again.' },
    });
  });

  return app;
}
