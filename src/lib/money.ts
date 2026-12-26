/**
 * Money helpers for the parts exchange and marketplace.
 * All stored amounts are integer pence; display uses GBP.
 */

const POUND_NUMBER = new Intl.NumberFormat('en-GB');

export function formatMoney(pence: number): string {
  const rounded = Math.round(Number.isFinite(pence) ? pence : 0);
  const sign = rounded < 0 ? '-' : '';
  const absolute = Math.abs(rounded);
  const pounds = Math.floor(absolute / 100);
  const remainder = absolute % 100;
  const hasPence = remainder !== 0;
  const fraction = hasPence ? `.${String(remainder).padStart(2, '0')}` : '';
  return `${sign}£${POUND_NUMBER.format(pounds)}${fraction}`;
}

/**
 * Parses a user-entered pound amount ("12.50", "2,000") into integer pence.
 * Returns null for missing, malformed, negative or over-precise input.
 */
const PLAIN_POUNDS = /^\d+(?:\.\d{1,2})?$/;
const GROUPED_POUNDS = /^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/;

export function poundsToPence(input: string): number | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!PLAIN_POUNDS.test(trimmed) && !GROUPED_POUNDS.test(trimmed)) return null;
  const cleaned = trimmed.replace(/,/g, '');

  const [whole, fraction = ''] = cleaned.split('.');
  const pounds = Number(whole);
  if (!Number.isSafeInteger(pounds)) return null;
  const pence = Number(fraction.padEnd(2, '0'));
  const total = pounds * 100 + pence;
  return Number.isSafeInteger(total) ? total : null;
}
