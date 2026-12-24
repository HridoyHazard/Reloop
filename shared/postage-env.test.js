import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  delete process.env.POSTAGE_PENCE;
  vi.resetModules();
});

describe('POSTAGE_PENCE environment override', () => {
  it('applies a valid integer pence override to marketplace and exchange postage', async () => {
    process.env.POSTAGE_PENCE = '400';
    vi.resetModules();
    const marketplace = await import('./marketplace-pricing.js');
    const exchange = await import('./parts-pricing.js');
    expect(marketplace.MARKETPLACE_POSTAGE_PENCE).toBe(400);
    expect(exchange.EXCHANGE_POSTAGE_PENCE).toBe(400);
    expect(
      marketplace.calculateOrderTotal({ itemPence: 5000, fulfilment: 'postage' }),
    ).toMatchObject({ postagePence: 400, totalPence: 5400 });
  });

  it('falls back to 349p when the override is missing, invalid, fractional or negative', async () => {
    for (const value of ['', 'abc', '3.5', '-1']) {
      process.env.POSTAGE_PENCE = value;
      vi.resetModules();
      const marketplace = await import('./marketplace-pricing.js');
      const exchange = await import('./parts-pricing.js');
      expect(marketplace.MARKETPLACE_POSTAGE_PENCE).toBe(349);
      expect(exchange.EXCHANGE_POSTAGE_PENCE).toBe(349);
    }
  });
});
