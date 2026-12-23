// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ExchangePartsPage } from './ExchangePartsPage';
import { listParts } from '../../lib/api-exchange';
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

const mockedListParts = vi.mocked(listParts);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderPage() {
  return render(
    <MemoryRouter>
      <ExchangePartsPage />
    </MemoryRouter>,
  );
}

const PARTS = [
  makePart({ id: 'p-1', slug: 'iphone-13-oled-display', title: 'iPhone 13 OLED display', category: 'phone', brand: 'Apple' }),
  makePart({ id: 'p-2', slug: 'galaxy-s22-amoled', title: 'Galaxy S22 AMOLED', category: 'phone', brand: 'Samsung', pricePence: 14500 }),
  makePart({ id: 'p-3', slug: 'macbook-air-battery', title: 'MacBook Air battery', category: 'laptop', brand: 'Apple', pricePence: 8900 }),
];

describe('ExchangePartsPage', () => {
  it('lists all parts and filters by category and brand', async () => {
    mockedListParts.mockResolvedValue(PARTS);
    renderPage();

    await screen.findByRole('heading', { name: 'iPhone 13 OLED display' });
    expect(screen.getByText('3 parts found')).toBeInTheDocument();

    // Filters are collapsed by default; open the panel.
    fireEvent.click(screen.getByRole('button', { name: /Filters/i }));

    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'phone' } });
    expect(screen.queryByRole('heading', { name: 'MacBook Air battery' })).not.toBeInTheDocument();
    expect(screen.getByText('2 parts found')).toBeInTheDocument();
    expect(screen.getByText('Category: Phone')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Brand'), { target: { value: 'Samsung' } });
    expect(screen.getByText('1 part found')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'iPhone 13 OLED display' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Galaxy S22 AMOLED' })).toBeInTheDocument();
    expect(screen.getByText('Brand: Samsung')).toBeInTheDocument();

    // Removing the category filter leaves the brand filter active.
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Category: Phone' }));
    expect(screen.getByText('1 part found')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Galaxy S22 AMOLED' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'iPhone 13 OLED display' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Brand: Samsung' }));
    expect(screen.getByText('3 parts found')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'iPhone 13 OLED display' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'MacBook Air battery' })).toBeInTheDocument();
  });

  it('shows a specific empty state when filters match nothing and can clear them', async () => {
    mockedListParts.mockResolvedValue(PARTS);
    renderPage();

    await screen.findByRole('heading', { name: 'iPhone 13 OLED display' });
    fireEvent.click(screen.getByRole('button', { name: /Filters/i }));
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'laptop' } });
    fireEvent.change(screen.getByLabelText('Brand'), { target: { value: 'Samsung' } });

    expect(
      await screen.findByText('No exchange parts match those filters'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Clear filters/i })[0]);
    expect(screen.getByText('3 parts found')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'iPhone 13 OLED display' })).toBeInTheDocument();
  });

  it('shows an honest placeholder when a part has no real photo and empty stock state', async () => {
    mockedListParts.mockResolvedValue(PARTS);
    const { unmount } = renderPage();
    await screen.findByRole('heading', { name: 'iPhone 13 OLED display' });
    expect(screen.getAllByText('No real product photo available.')).toHaveLength(3);
    unmount();

    mockedListParts.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText('No exchange parts are listed yet')).toBeInTheDocument();
  });

  it('recovers from a loading error with retry', async () => {
    mockedListParts.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(PARTS);
    renderPage();

    expect(
      await screen.findByText(/We could not load the exchange parts right now/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    await screen.findByRole('heading', { name: 'iPhone 13 OLED display' });
    expect(mockedListParts).toHaveBeenCalledTimes(2);
  });
});
