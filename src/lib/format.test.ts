import { describe, expect, it } from 'vitest';
import {
  bookingDisplayName,
  fieldIdFor,
  formatDateLong,
  formatDateShort,
  formatDateShortYear,
  formatDayMonth,
  formatGBP,
  formatMethodWhen,
  formatWeekday,
  getStudentDiscountStatus,
  studentStatusLabel,
  toFieldErrors,
} from './format';
import type { Booking } from '../types';

describe('formatGBP', () => {
  it('drops pence for whole pounds and keeps them for part-pound amounts', () => {
    expect(formatGBP(5900)).toBe('£59');
    expect(formatGBP(5015)).toBe('£50.15');
    expect(formatGBP(0)).toBe('£0');
  });
});

describe('date formatters', () => {
  it('formats a date-only string without local-time drift', () => {
    expect(formatDateLong('2026-12-23')).toBe('Wednesday, 23 December 2026');
    expect(formatDateShort('2026-12-23')).toBe('Wed 23 Dec');
    expect(formatDateShortYear('2026-12-23')).toBe('23 Dec 2026');
    expect(formatWeekday('2026-12-23')).toBe('Wed');
    expect(formatDayMonth('2026-12-23')).toBe('23 Dec');
  });
});

describe('formatMethodWhen', () => {
  it('uses a posting date for postal bookings and a slot for in-person bookings', () => {
    expect(formatMethodWhen('postal', '2026-12-23', 'Tracked 48')).toBe('Post on Wednesday, 23 December 2026');
    expect(formatMethodWhen('studio', '2026-12-23', '10:00')).toBe('Wednesday, 23 December 2026 at 10:00');
  });
});

describe('student discount status', () => {
  it('is not-student when the discount is not requested', () => {
    expect(getStudentDiscountStatus(false, 'student@ucl.ac.uk')).toBe('not-student');
  });

  it('verifies .ac.uk emails instantly, case-insensitively', () => {
    expect(getStudentDiscountStatus(true, 'student@UCL.AC.UK')).toBe('verified');
  });

  it('keeps non-.ac.uk students pending an ID check', () => {
    expect(getStudentDiscountStatus(true, 'student@gmail.com')).toBe('pending-id-check');
    expect(getStudentDiscountStatus(true, '')).toBe('pending-id-check');
  });

  it('gives a human-readable label for each status', () => {
    expect(studentStatusLabel('verified')).toMatch(/verified/i);
    expect(studentStatusLabel('pending-id-check')).toMatch(/student ID/i);
    expect(studentStatusLabel('not-student')).toMatch(/no student discount/i);
  });
});

describe('field error mapping', () => {
  it('maps known fields to stable element ids and falls back for unknown fields', () => {
    expect(fieldIdFor('email')).toBe('field-email');
    expect(fieldIdFor('addressLine')).toBe('field-addressLine');
    expect(fieldIdFor('termsAccepted')).toBe('field-termsAccepted');
    expect(fieldIdFor('date')).toBe('field-date');
  });

  it('converts issues to field errors, keeping only the first message per field', () => {
    const errors = toFieldErrors([
      { path: ['email'], message: 'Enter a valid email address' },
      { path: ['email'], message: 'Duplicate message' },
      { path: ['postcode'], message: 'Enter a valid postcode' },
      { path: [], message: 'Form-level problem' },
    ]);

    expect(errors).toEqual([
      { field: 'email', message: 'Enter a valid email address', targetId: 'field-email' },
      { field: 'postcode', message: 'Enter a valid postcode', targetId: 'field-postcode' },
      { field: 'form', message: 'Form-level problem', targetId: 'field-form' },
    ]);
  });
});

describe('bookingDisplayName', () => {
  it('joins first and last name without stray spaces', () => {
    const booking = { customer: { firstName: 'Ada', lastName: 'Lovelace' } } as Booking;
    expect(bookingDisplayName(booking)).toBe('Ada Lovelace');
  });
});
