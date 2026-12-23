import { describe, expect, it } from 'vitest';
import catalog from './catalog.json';
import { calculateQuote, formatGBP, getRepair, isStudentEmail } from './pricing.js';

describe('pricing rules', () => {
  it('returns a standard quote with no discount for non-students', () => {
    expect(calculateQuote(catalog, 'phone-battery', false)).toEqual({
      repairId: 'phone-battery',
      basePence: 4500,
      discountPercent: 15,
      discountPence: 0,
      totalPence: 4500,
      studentDiscountApplied: false,
    });
  });

  it('applies the 15% student discount using integer pence', () => {
    const quote = calculateQuote(catalog, 'phone-battery', true);

    expect(quote).toMatchObject({
      basePence: 4500,
      discountPence: 675,
      totalPence: 3825,
      studentDiscountApplied: true,
    });
  });

  it('rounds student discounts to the nearest penny', () => {
    const quote = calculateQuote(catalog, 'phone-screen', true);

    expect(quote.basePence).toBe(5900);
    expect(quote.discountPence).toBe(885);
    expect(quote.totalPence).toBe(5015);
  });

  it('returns null for an unknown repair', () => {
    expect(calculateQuote(catalog, 'phone-teleport', true)).toBeNull();
  });

  it('verifies university emails ending in .ac.uk', () => {
    expect(isStudentEmail('ada@student.ucl.ac.uk')).toBe(true);
    expect(isStudentEmail('ADA@QMUL.AC.UK')).toBe(true);
    expect(isStudentEmail('ada@gmail.com')).toBe(false);
    expect(isStudentEmail('ada@ac.uk.example')).toBe(false);
    expect(isStudentEmail('')).toBe(false);
  });

  it('formats whole pounds without pence and part-pounds with pence', () => {
    expect(formatGBP(5900)).toBe('£59');
    expect(formatGBP(3825)).toBe('£38.25');
    expect(formatGBP(0)).toBe('£0');
  });

  it('finds a repair by id and returns null otherwise', () => {
    expect(getRepair(catalog, 'laptop-ssd')?.name).toBe('SSD upgrade');
    expect(getRepair(catalog, 'nope')).toBeNull();
  });
});

describe('catalog sanity', () => {
  it('has a 15% student discount and 220-repair Year 1 target', () => {
    expect(catalog.discountPercent).toBe(15);
    expect(catalog.plannedRepairs).toBe(220);
  });

  it('lists six phone and six laptop repairs, with common repairs inside the proposed £45–£85 range', () => {
    const phones = catalog.repairs.filter((repair) => repair.category === 'phone');
    const laptops = catalog.repairs.filter((repair) => repair.category === 'laptop');

    expect(phones).toHaveLength(6);
    expect(laptops).toHaveLength(6);
    for (const repair of catalog.repairs) {
      expect(repair.id).toMatch(/^(phone|laptop)-[a-z-]+$/);
      if (repair.id.endsWith('diagnostic')) {
        expect(repair.price).toBe(25);
      } else {
        expect(repair.price).toBeGreaterThanOrEqual(45);
        expect(repair.price).toBeLessThanOrEqual(85);
      }
    }
  });

  it('has unique repair ids and at least four popular repairs', () => {
    const ids = catalog.repairs.map((repair) => repair.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(catalog.repairs.filter((repair) => repair.popular).length).toBeGreaterThanOrEqual(4);
  });

  it('defines the three handover methods', () => {
    expect(catalog.methods.map((method) => method.id)).toEqual(['studio', 'popup', 'postal']);
  });
});
