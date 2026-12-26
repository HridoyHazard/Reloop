import { describe, expect, it } from 'vitest';
import { bookingSchema, detailsSchema } from '../../shared/validation.js';
import { toFieldErrors } from './format';

const validDetails = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  phone: '07700 900123',
  brand: 'Apple',
  model: 'iPhone 13',
  notes: '',
  addressLine: '',
  postcode: '',
  termsAccepted: true,
};

describe('booking validation mapping', () => {
  it('maps missing details to linked field errors', () => {
    const result = detailsSchema.safeParse({
      ...validDetails,
      firstName: '',
      email: 'not-an-email',
      termsAccepted: false,
      method: 'studio',
    });

    expect(result.success).toBe(false);
    const errors = toFieldErrors(result.error!.issues);
    expect(errors.map((error) => error.field)).toEqual(['firstName', 'email', 'termsAccepted']);
    expect(errors.every((error) => error.targetId === `field-${error.field}`)).toBe(true);
  });

  it('requires an address and postcode for postal handovers', () => {
    const result = detailsSchema.safeParse({ ...validDetails, method: 'postal' });
    expect(result.success).toBe(false);
    const fields = toFieldErrors(result.error!.issues).map((error) => error.field);
    expect(fields).toContain('addressLine');
    expect(fields).toContain('postcode');
  });

  it('accepts a complete studio booking payload', () => {
    const result = bookingSchema.safeParse({
      ...validDetails,
      repairId: 'phone-screen',
      method: 'studio',
      date: '2026-12-23',
      slot: '10:00',
      isStudent: true,
    });
    expect(result.success).toBe(true);
  });

  it('rejects punctuation-only and overlong phone numbers', () => {
    for (const phone of ['-------', '1234567890123456']) {
      const result = detailsSchema.safeParse({ ...validDetails, phone, method: 'studio' });
      expect(result.success).toBe(false);
      expect(toFieldErrors(result.error!.issues).map((error) => error.field)).toContain('phone');
    }
  });
});
