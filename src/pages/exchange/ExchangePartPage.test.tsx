// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ExchangePartPage } from './ExchangePartPage';
import { estimateTradeIn, getPart } from '../../lib/api-exchange';
import { ApiError } from '../../lib/api';
import { makePart } from './test-fixtures';

vi.mock('../../lib/api-exchange', () => ({
  listParts: vi.fn(),
  getPart: vi.fn(),
  estimateTradeIn: vi.fn(),
  createExchangeRequest: vi.fn(),
  listExchangeRequests: vi.fn(),
  getExchangeRequest: vi.fn(),
  cancelExchangeRequest: vi.fn(),
  checkoutExchangeRequest: vi.fn(),
}));

const mockedGetPart = vi.mocked(getPart);
const mockedEstimateTradeIn = vi.mocked(estimateTradeIn);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderPage(slug = 'iphone-13-oled-display') {
  return render(
    <MemoryRouter initialEntries={[`/exchange/parts/${slug}`]}>
      <Routes>
        <Route path="/exchange/parts/:slug" element={<ExchangePartPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const ESTIMATE = {
  estimatePence: 4100,
  capped: false,
  rawPence: 4140,
  basePence: 6000,
  factors: { condition: 0.75, age: 0.8, brand: 1.15 },
  currency: 'GBP',
  indicative: true,
};

describe('ExchangePartPage', () => {
  it('shows the part, an honest photo placeholder and a start link carrying the slug', async () => {
    mockedGetPart.mockResolvedValue(makePart());
    renderPage();

    expect(await screen.findByRole('heading', { name: 'iPhone 13 OLED display assembly' })).toBeInTheDocument();
    expect(screen.getByText('£129')).toBeInTheDocument();
    expect(screen.getByText('No real product photo available.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Start exchange/i })).toHaveAttribute(
      'href',
      '/exchange/new?part=iphone-13-oled-display',
    );
    expect(mockedGetPart).toHaveBeenCalledWith('iphone-13-oled-display');
  });

  it('shows a not-found state for unknown parts', async () => {
    mockedGetPart.mockRejectedValue(new ApiError('Missing', 404, 'not_found'));
    renderPage('missing-part');

    expect(await screen.findByText("We couldn't find that exchange part")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse exchange parts' })).toHaveAttribute(
      'href',
      '/exchange/parts',
    );
  });

  it('retries after a loading error', async () => {
    mockedGetPart.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(makePart());
    renderPage();

    expect(await screen.findByText(/We could not load this exchange part/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    await screen.findByRole('heading', { name: 'iPhone 13 OLED display assembly' });
    expect(mockedGetPart).toHaveBeenCalledTimes(2);
  });

  it('validates the estimate form before calling the server', async () => {
    mockedGetPart.mockResolvedValue(makePart());
    renderPage();
    await screen.findByRole('heading', { name: 'iPhone 13 OLED display assembly' });

    fireEvent.change(screen.getByLabelText(/Old part brand/i), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText(/Age of the old part/i), { target: { value: '2.5' } });
    fireEvent.click(screen.getByRole('button', { name: /Get indicative estimate/i }));

    expect(mockedEstimateTradeIn).not.toHaveBeenCalled();
    expect(screen.getAllByText('Enter the brand').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Enter the age in whole months').length).toBeGreaterThan(0);
  });

  it('shows the indicative credit and breakdown, updating postage when toggled', async () => {
    mockedGetPart.mockResolvedValue(makePart());
    mockedEstimateTradeIn.mockResolvedValue(ESTIMATE);
    renderPage();
    await screen.findByRole('heading', { name: 'iPhone 13 OLED display assembly' });

    fireEvent.click(screen.getByRole('button', { name: /Get indicative estimate/i }));

    expect(await screen.findByText(/Indicative old-part credit/i)).toBeInTheDocument();
    expect(mockedEstimateTradeIn).toHaveBeenCalledWith({
      category: 'phone',
      condition: 'good',
      ageMonths: 24,
      brand: 'Apple',
      partPricePence: 12900,
    });
    expect(screen.getByText('£41')).toBeInTheDocument();

    const breakdown = screen.getByRole('heading', { name: 'Indicative exchange breakdown' }).closest('section') as HTMLElement;
    expect(within(breakdown).getByText('£129')).toBeInTheDocument();
    expect(within(breakdown).getByText('−£41')).toBeInTheDocument();
    expect(within(breakdown).getByText('£88')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tracked postage' }));
    expect(within(breakdown).getByText('£3.49')).toBeInTheDocument();
    expect(within(breakdown).getByText('£91.49')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Change estimate details' }));
    expect(document.getElementById('field-estimateCategory')).toHaveFocus();
  });

  it('shows a note when the estimate is capped at 60% of the part price', async () => {
    mockedGetPart.mockResolvedValue(makePart({ pricePence: 5000 }));
    mockedEstimateTradeIn.mockResolvedValue({ ...ESTIMATE, estimatePence: 3000, capped: true });
    renderPage();
    await screen.findByRole('heading', { name: 'iPhone 13 OLED display assembly' });

    fireEvent.click(screen.getByRole('button', { name: /Get indicative estimate/i }));
    expect(await screen.findByText(/capped at 60% of the part price/i)).toBeInTheDocument();
  });

  it('surfaces server 422 details as field errors', async () => {
    mockedGetPart.mockResolvedValue(makePart());
    mockedEstimateTradeIn.mockRejectedValue(
      new ApiError('Validation failed', 422, 'validation_error', [
        { field: 'brand', message: 'Enter the brand' },
      ]),
    );
    renderPage();
    await screen.findByRole('heading', { name: 'iPhone 13 OLED display assembly' });

    fireEvent.click(screen.getByRole('button', { name: /Get indicative estimate/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Enter the brand').length).toBeGreaterThan(0);
    });
    expect(screen.getByLabelText(/Old part brand/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText(/Indicative old-part credit/i)).not.toBeInTheDocument();
  });
});
