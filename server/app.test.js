import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from './app.js';

const NOW = new Date('2026-12-17T10:00:00.000Z'); // Thursday 10:00 in London

let tempDir;
let dataFile;
let app;

function makeApp(now = NOW) {
  return createApp({ dataFile, now: () => now, rateLimit: false });
}

function validBooking(overrides = {}) {
  return {
    repairId: 'phone-battery',
    method: 'studio',
    date: '2026-12-17',
    slot: '11:30',
    isStudent: false,
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '07700 900123',
    brand: 'Apple',
    model: 'iPhone 13',
    notes: 'Battery drains quickly.',
    termsAccepted: true,
    ...overrides,
  };
}

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reloop-test-'));
  dataFile = path.join(tempDir, 'bookings.json');
  app = makeApp();
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('health and security', () => {
  it('reports healthy and hides the Express signature', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { status: 'ok' } });
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['permissions-policy']).toContain('camera=()');
  });

  it('rejects unknown API routes with JSON rather than the SPA shell', async () => {
    const response = await request(app).get('/api/nope');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });
});

describe('GET /api/availability', () => {
  it('returns studio days with no Sundays and no slots already within the next hour', async () => {
    const response = await request(app).get('/api/availability?method=studio');

    expect(response.status).toBe(200);
    expect(response.body.data.method).toBe('studio');
    expect(response.body.data.label).toBe('East London studio');
    const days = response.body.data.days;
    expect(days.length).toBeGreaterThan(0);
    expect(days[0].date).toBe('2026-12-17');
    expect(days.every((day) => day.dayOfWeek !== 0)).toBe(true);
    expect(days[0].slots.some((slot) => slot.time === '10:00')).toBe(false);
    expect(days[0].slots.some((slot) => slot.time === '11:30' && slot.available)).toBe(true);
  });

  it('returns only Wednesdays for the campus pop-up', async () => {
    const response = await request(app).get('/api/availability?method=popup');

    expect(response.status).toBe(200);
    expect(response.body.data.method).toBe('popup');
    expect(response.body.data.days.length).toBeGreaterThan(0);
    expect(response.body.data.days.every((day) => day.dayOfWeek === 3)).toBe(true);
    expect(response.body.data.days[0].date).toBe('2026-12-23');
    expect(response.body.data.days[0].slots.map((slot) => slot.time)).toEqual(['11:00', '12:00', '13:00', '14:00']);
  });

  it('returns weekdays with a tracked post slot for postal repairs', async () => {
    const response = await request(app).get('/api/availability?method=postal');

    expect(response.status).toBe(200);
    expect(response.body.data.days.length).toBeGreaterThan(0);
    expect(response.body.data.days.every((day) => day.dayOfWeek >= 1 && day.dayOfWeek <= 5)).toBe(true);
    expect(response.body.data.days[0].slots).toEqual([{ time: 'Tracked 48', available: true, remaining: null }]);
  });

  it('rejects an unknown method', async () => {
    const response = await request(app).get('/api/availability?method=teleport');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid_method');
  });
});

describe('POST /api/bookings', () => {
  it('creates a booking using the server-side quote and ignores tampered totals', async () => {
    const response = await request(app)
      .post('/api/bookings')
      .send(
        validBooking({
          isStudent: true,
          email: 'ada@student.ucl.ac.uk',
          totalPence: 1,
          discountPence: 9999,
        }),
      );

    expect(response.status).toBe(201);
    expect(response.body.data.reference).toMatch(/^RL-[A-Z0-9]{8}$/);
    expect(response.body.data.status).toBe('confirmed');
    expect(response.body.data.repairName).toBe('Battery replacement');
    expect(response.body.data.quote).toMatchObject({
      basePence: 4500,
      discountPercent: 15,
      discountPence: 675,
      totalPence: 3825,
      studentDiscountApplied: true,
    });
    expect(response.body.data.studentDiscountStatus).toBe('verified');
    expect(response.body.data.customer.email).toBe('ada@student.ucl.ac.uk');
  });

  it('marks a non-university student email as pending an ID check', async () => {
    const response = await request(app)
      .post('/api/bookings')
      .send(validBooking({ isStudent: true, email: 'ada@gmail.com', slot: '13:00' }));

    expect(response.status).toBe(201);
    expect(response.body.data.quote.totalPence).toBe(3825);
    expect(response.body.data.studentDiscountStatus).toBe('pending-id-check');
  });

  it('does not discount a non-student even with a university email', async () => {
    const response = await request(app)
      .post('/api/bookings')
      .send(validBooking({ isStudent: false, email: 'ada@student.ucl.ac.uk', slot: '13:00' }));

    expect(response.status).toBe(201);
    expect(response.body.data.quote.discountPence).toBe(0);
    expect(response.body.data.quote.totalPence).toBe(4500);
    expect(response.body.data.studentDiscountStatus).toBe('not-student');
  });

  it('rejects missing details and unaccepted terms with field-level 422 errors', async () => {
    const response = await request(app)
      .post('/api/bookings')
      .send(validBooking({ firstName: '', email: 'not-an-email', termsAccepted: false }));

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('validation_error');
    const fields = response.body.error.details.map((detail) => detail.field);
    expect(fields).toEqual(expect.arrayContaining(['firstName', 'email', 'termsAccepted']));
  });

  it('requires an address and postcode for postal bookings', async () => {
    const response = await request(app)
      .post('/api/bookings')
      .send(validBooking({ method: 'postal', date: '2026-12-18', slot: 'Tracked 48', addressLine: '', postcode: '' }));

    expect(response.status).toBe(422);
    const fields = response.body.error.details.map((detail) => detail.field);
    expect(fields).toEqual(expect.arrayContaining(['addressLine', 'postcode']));
  });

  it('rejects an unknown repair id', async () => {
    const response = await request(app)
      .post('/api/bookings')
      .send(validBooking({ repairId: 'phone-teleport' }));

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('invalid_repair');
  });

  it('enforces studio slot capacity and frees the slot when a booking is cancelled', async () => {
    const payload = validBooking({ slot: '14:30' });
    const first = await request(app).post('/api/bookings').send(payload);
    const second = await request(app).post('/api/bookings').send({ ...payload, email: 'grace@example.com' });
    const third = await request(app).post('/api/bookings').send({ ...payload, email: 'linus@example.com' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(third.status).toBe(409);
    expect(third.body.error.code).toBe('slot_unavailable');

    const cancel = await request(app)
      .post(`/api/bookings/${first.body.data.reference}/cancel`)
      .send({ email: payload.email });
    expect(cancel.status).toBe(200);

    const rebooked = await request(app).post('/api/bookings').send({ ...payload, email: 'linus@example.com' });
    expect(rebooked.status).toBe(201);
  });

  it('rejects a slot outside the availability rules', async () => {
    const response = await request(app)
      .post('/api/bookings')
      .send(validBooking({ date: '2026-12-20', slot: '11:30' })); // Sunday

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('slot_unavailable');
  });
});

describe('lookup and cancellation', () => {
  async function createBooking(overrides = {}) {
    const response = await request(app)
      .post('/api/bookings')
      .send(validBooking({ slot: '16:00', ...overrides }));
    expect(response.status).toBe(201);
    return response.body.data;
  }

  it('looks up a booking with matching reference and email, case-insensitively', async () => {
    const booking = await createBooking({ email: 'Ada@Example.com' });

    const response = await request(app)
      .post('/api/bookings/lookup')
      .send({ reference: booking.reference.toLowerCase(), email: 'ADA@EXAMPLE.COM' });

    expect(response.status).toBe(200);
    expect(response.body.data.reference).toBe(booking.reference);
    expect(response.body.data.quote.totalPence).toBe(4500);
  });

  it('returns the same generic 404 for a wrong email or unknown reference', async () => {
    const booking = await createBooking();

    const wrongEmail = await request(app)
      .post('/api/bookings/lookup')
      .send({ reference: booking.reference, email: 'wrong@example.com' });
    const wrongRef = await request(app)
      .post('/api/bookings/lookup')
      .send({ reference: 'RL-DOESNOTEXIST', email: 'ada@example.com' });

    expect(wrongEmail.status).toBe(404);
    expect(wrongRef.status).toBe(404);
    expect(wrongEmail.body.error.code).toBe('not_found');
    expect(wrongRef.body.error.code).toBe('not_found');
    expect(wrongEmail.body.error.message).toBe(wrongRef.body.error.message);
  });

  it('cancels once, records the timestamp and rejects a second cancellation', async () => {
    const booking = await createBooking();

    const wrongEmail = await request(app)
      .post(`/api/bookings/${booking.reference}/cancel`)
      .send({ email: 'wrong@example.com' });
    expect(wrongEmail.status).toBe(404);

    const first = await request(app)
      .post(`/api/bookings/${booking.reference}/cancel`)
      .send({ email: 'ada@example.com' });
    expect(first.status).toBe(200);
    expect(first.body.data.status).toBe('cancelled');
    expect(first.body.data.cancelledAt).toBe('2026-12-17T10:00:00.000Z');

    const second = await request(app)
      .post(`/api/bookings/${booking.reference}/cancel`)
      .send({ email: 'ada@example.com' });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('already_cancelled');
  });
});

describe('GET /api/stats', () => {
  it('counts active bookings and exposes labelled Year 1 estimates', async () => {
    const create = (overrides) => request(app).post('/api/bookings').send(validBooking(overrides));
    const first = await create({ slot: '11:30' });
    await create({ slot: '13:00', email: 'grace@example.com' });
    await request(app)
      .post(`/api/bookings/${first.body.data.reference}/cancel`)
      .send({ email: 'ada@example.com' });

    const response = await request(app).get('/api/stats');

    expect(response.status).toBe(200);
    expect(response.body.data.activeBookings).toBe(1);
    expect(response.body.data.plannedRepairs).toBe(220);
    expect(response.body.data.impact.logged.ewasteKg).toBe(0.2);
    expect(response.body.data.impact.logged.co2eKg).toBe(12);
    expect(response.body.data.impact.yearOneTarget).toMatchObject({ ewasteKg: 44, co2eKg: 2640 });
    expect(response.body.data.impact.assumptions.note).toMatch(/Illustrative planning assumptions/);
  });
});
