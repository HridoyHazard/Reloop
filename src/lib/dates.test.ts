import { describe, expect, it } from 'vitest';
import { formatDateOnly, formatDateTime, formatMonthYear } from './dates';

describe('date formatting helpers', () => {
  const iso = '2026-09-15T10:30:00.000Z';

  it('formats valid ISO dates for display', () => {
    expect(formatDateOnly(iso)).toContain('September 2026');
    expect(formatMonthYear(iso)).toBe('September 2026');
    expect(formatDateTime(iso)).toMatch(/2026/);
  });

  it('returns an empty string for missing or invalid dates', () => {
    expect(formatDateOnly(null)).toBe('');
    expect(formatDateOnly(undefined)).toBe('');
    expect(formatDateOnly('not-a-date')).toBe('');
    expect(formatMonthYear('not-a-date')).toBe('');
    expect(formatDateTime('')).toBe('');
    expect(formatDateTime('not-a-date')).toBe('');
  });
});
