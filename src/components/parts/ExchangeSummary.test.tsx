// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ExchangeSummary } from './ExchangeSummary';
import type { ExchangePricing } from '../../types';

afterEach(cleanup);

const BASE: ExchangePricing = {
  partPricePence: 12900,
  tradeInValuePence: 4200,
  appliedCreditPence: 4200,
  unusedCreditPence: 0,
  serviceFeePence: 0,
  postagePence: 349,
  payablePence: 9049,
  currency: 'GBP',
};

describe('ExchangeSummary', () => {
  it('renders part price, credit, fee, postage and total from props', () => {
    render(<ExchangeSummary pricing={BASE} />);

    expect(screen.getByText('Part price').nextElementSibling).toHaveTextContent('£129');
    expect(screen.getByText('Old-part credit').nextElementSibling).toHaveTextContent('−£42');
    expect(screen.getByText('Service fee').nextElementSibling).toHaveTextContent('£0');
    expect(screen.getByText('Postage').nextElementSibling).toHaveTextContent('£3.49');
    expect(screen.getByText('Total to pay').nextElementSibling).toHaveTextContent('£90.49');
  });

  it('never recomputes the total — it displays payablePence verbatim', () => {
    render(
      <ExchangeSummary
        pricing={{
          ...BASE,
          partPricePence: 500,
          tradeInValuePence: 400,
          appliedCreditPence: 400,
          serviceFeePence: 0,
          postagePence: 0,
          payablePence: 777,
        }}
      />,
    );

    expect(screen.getByText('Total to pay').nextElementSibling).toHaveTextContent('£7.77');
    expect(screen.getByText('Part price').nextElementSibling).toHaveTextContent('£5');
  });

  it('explains unused old-part credit without paying it out', () => {
    render(
      <ExchangeSummary
        pricing={{
          ...BASE,
          partPricePence: 12900,
          tradeInValuePence: 20000,
          appliedCreditPence: 12900,
          unusedCreditPence: 7100,
          payablePence: 349,
        }}
      />,
    );

    const note = screen.getByText(/cannot be paid out in cash/i);
    expect(note).toHaveTextContent('£200');
    expect(note).toHaveTextContent('£71');
  });

  it('uses the provided title and note', () => {
    render(
      <ExchangeSummary
        pricing={BASE}
        title="Indicative breakdown"
        note="Final value confirmed after assessment."
      />,
    );

    expect(screen.getByRole('heading', { name: 'Indicative breakdown' })).toBeInTheDocument();
    expect(screen.getByText('Final value confirmed after assessment.')).toBeInTheDocument();
  });
});
