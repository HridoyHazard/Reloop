import { describe, expect, it } from 'vitest';
import { formatMoney, poundsToPence } from './money';

describe('formatMoney', () => {
  it('formats whole-pound amounts without pence', () => {
    expect(formatMoney(500)).toBe('£5');
    expect(formatMoney(200000)).toBe('£2,000');
  });

  it('formats mixed amounts with two decimal places', () => {
    expect(formatMoney(12345)).toBe('£123.45');
    expect(formatMoney(349)).toBe('£3.49');
  });

  it('formats zero', () => {
    expect(formatMoney(0)).toBe('£0');
  });
});

describe('poundsToPence', () => {
  it('converts pound input to integer pence', () => {
    expect(poundsToPence('12.50')).toBe(1250);
    expect(poundsToPence('12')).toBe(1200);
    expect(poundsToPence('0.99')).toBe(99);
    expect(poundsToPence(' 2,000 ')).toBe(200000);
  });

  it('rejects missing, malformed or over-precise input', () => {
    expect(poundsToPence('')).toBeNull();
    expect(poundsToPence('abc')).toBeNull();
    expect(poundsToPence('-1')).toBeNull();
    expect(poundsToPence('12.345')).toBeNull();
    expect(poundsToPence('1,2')).toBeNull();
    expect(poundsToPence('12,34')).toBeNull();
    expect(poundsToPence('1,2345')).toBeNull();
    expect(poundsToPence(',500')).toBeNull();
  });
});
