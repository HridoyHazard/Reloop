// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readLastBooking, saveLastBooking } from './session';
import type { Booking } from '../types';

const booking = { reference: 'RL-AB12CD34' } as Booking;

afterEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('booking session cache', () => {
  it('round-trips a booking by reference', () => {
    saveLastBooking(booking);

    expect(readLastBooking('RL-AB12CD34')).toEqual(booking);
  });

  it('returns null for an unknown or mismatched reference', () => {
    expect(readLastBooking('RL-MISSING')).toBeNull();

    sessionStorage.setItem('reloop:booking:RL-AB12CD34', JSON.stringify({ reference: 'RL-OTHER' }));
    expect(readLastBooking('RL-AB12CD34')).toBeNull();
  });

  it('returns null for corrupted stored JSON', () => {
    sessionStorage.setItem('reloop:booking:RL-BROKEN', '{not-json');
    expect(readLastBooking('RL-BROKEN')).toBeNull();
  });

  it('swallows storage failures when saving', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    expect(() => saveLastBooking(booking)).not.toThrow();
  });
});
