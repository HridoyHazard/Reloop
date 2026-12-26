import { expect, test } from '@playwright/test';

test.describe('API contract smoke checks', () => {
  test('health endpoint responds with ok', async ({ request }) => {
    const response = await request.get('/api/health');
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ data: { status: 'ok' } });
  });

  test('unknown API routes return JSON 404 rather than the SPA shell', async ({ request }) => {
    const response = await request.get('/api/does-not-exist');
    expect(response.status()).toBe(404);
    expect(response.headers()['content-type']).toContain('application/json');
    expect((await response.json()).error.code).toBe('not_found');
  });

  test('availability returns bookable days for each method', async ({ request }) => {
    for (const method of ['studio', 'popup', 'postal']) {
      const response = await request.get(`/api/availability?method=${method}`);
      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body.data.method).toBe(method);
      expect(body.data.days.length).toBeGreaterThan(0);
      expect(body.data.days.every((day: { slots: unknown[] }) => day.slots.length > 0)).toBe(true);
    }

    const invalid = await request.get('/api/availability?method=teleport');
    expect(invalid.status()).toBe(400);
    expect((await invalid.json()).error.code).toBe('invalid_method');
  });

  test('server calculates the quote and ignores tampered client totals', async ({ request }) => {
    const availability = await (await request.get('/api/availability?method=studio')).json();
    const day = availability.data.days.find((entry: { slots: Array<{ available: boolean }> }) =>
      entry.slots.some((slot) => slot.available),
    );
    const slot = day.slots.find((entry: { available: boolean }) => entry.available);

    const response = await request.post('/api/bookings', {
      data: {
        repairId: 'phone-screen',
        method: 'studio',
        date: day.date,
        slot: slot.time,
        isStudent: true,
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@ucl.ac.uk',
        phone: '07700 900123',
        brand: 'Apple',
        model: 'iPhone 13',
        notes: '',
        addressLine: '',
        postcode: '',
        termsAccepted: true,
        totalPence: 1,
        quote: { totalPence: 1 },
      },
    });

    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.data.reference).toMatch(/^RL-[A-F0-9]{8}$/);
    expect(body.data.quote).toMatchObject({
      basePence: 5900,
      discountPercent: 15,
      discountPence: 885,
      totalPence: 5015,
      studentDiscountApplied: true,
    });
    expect(body.data.studentDiscountStatus).toBe('verified');
    expect(body.data.status).toBe('confirmed');
  });

  test('validation errors use 422 with field-level details and no stack traces', async ({ request }) => {
    const response = await request.post('/api/bookings', {
      data: { repairId: 'phone-screen', method: 'studio', date: '', slot: '', termsAccepted: false },
    });
    expect(response.status()).toBe(422);
    const body = await response.json();
    expect(body.error.code).toBe('validation_error');
    expect(body.error.details.length).toBeGreaterThan(0);
    expect(JSON.stringify(body)).not.toMatch(/stack|node_modules|at\s+\w+\s+\(/i);
  });

  test('lookup requires matching reference and email and returns generic 404 otherwise', async ({ request }) => {
    const response = await request.post('/api/bookings/lookup', {
      data: { reference: 'RL-MISSING1', email: 'nobody@example.com' },
    });
    expect(response.status()).toBe(404);
    const body = await response.json();
    expect(body.error.code).toBe('not_found');
    expect(body.error.message).toBe(
      "We couldn't find a booking with those details. Check your reference and email and try again.",
    );
  });

  test('server exposes security headers and hides its signature', async ({ request }) => {
    const response = await request.get('/api/health');
    expect(response.headers()['x-powered-by']).toBeUndefined();
    expect(response.headers()['x-content-type-options']).toBe('nosniff');
    expect(response.headers()['content-security-policy']).toContain("default-src 'self'");
    expect(response.headers()['x-frame-options']).toMatch(/^(SAMEORIGIN|DENY)$/);
    expect(response.headers()['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
    expect(response.headers()['cache-control']).toBe('no-store');
    expect(response.headers()['permissions-policy']).toContain('camera=()');
  });
});
