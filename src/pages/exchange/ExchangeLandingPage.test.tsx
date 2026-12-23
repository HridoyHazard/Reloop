// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ExchangeLandingPage } from './ExchangeLandingPage';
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
      <ExchangeLandingPage />
    </MemoryRouter>,
  );
}

describe('ExchangeLandingPage', () => {
  it('shows the worked example using real pricing numbers and carries the part slug', async () => {
    mockedListParts.mockResolvedValue([makePart()]);
    renderPage();

    expect(screen.getByRole('heading', { name: /Trade in your old part/i })).toBeInTheDocument();

    const totalRow = screen.getByText('You pay').closest('.booking-summary__total');
    expect(totalRow).not.toBeNull();
    expect(within(totalRow as HTMLElement).getByText('£88')).toBeInTheDocument();

    const creditRow = screen.getByText('Old-part credit (Good, 24 months)').closest('div');
    expect(within(creditRow as HTMLElement).getByText('−£41')).toBeInTheDocument();

    const startLink = screen.getByRole('link', { name: /Start this exchange/i });
    expect(startLink).toHaveAttribute('href', '/exchange/new?part=iphone-13-oled-display');

    const browseLinks = screen.getAllByRole('link', { name: /Browse exchange parts/i });
    expect(browseLinks.length).toBeGreaterThan(0);
    for (const link of browseLinks) {
      expect(link).toHaveAttribute('href', '/exchange/parts');
    }

    await screen.findByRole('heading', { name: 'iPhone 13 OLED display assembly' });
  });

  it('renders up to three featured parts and an honest photo placeholder', async () => {
    mockedListParts.mockResolvedValue([
      makePart({ id: 'p-1', slug: 'one', title: 'Featured one', featured: true }),
      makePart({ id: 'p-2', slug: 'two', title: 'Featured two', featured: true }),
      makePart({ id: 'p-3', slug: 'three', title: 'Featured three', featured: true }),
      makePart({ id: 'p-4', slug: 'four', title: 'Not featured', featured: false }),
    ]);
    renderPage();

    await screen.findByRole('heading', { name: 'Featured one' });
    expect(screen.getByRole('heading', { name: 'Featured two' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Featured three' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Not featured' })).not.toBeInTheDocument();

    expect(screen.getAllByText('No real product photo available.')).toHaveLength(3);
  });

  it('falls back to the first three parts when none are featured', async () => {
    mockedListParts.mockResolvedValue([
      makePart({ id: 'p-1', slug: 'one', title: 'Part one', featured: false }),
      makePart({ id: 'p-2', slug: 'two', title: 'Part two', featured: false }),
      makePart({ id: 'p-3', slug: 'three', title: 'Part three', featured: false }),
      makePart({ id: 'p-4', slug: 'four', title: 'Part four', featured: false }),
    ]);
    renderPage();

    await screen.findByRole('heading', { name: 'Part one' });
    expect(screen.getByRole('heading', { name: 'Part two' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Part three' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Part four' })).not.toBeInTheDocument();
  });

  it('recovers from a loading error with the retry button', async () => {
    mockedListParts
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([makePart()]);
    renderPage();

    expect(
      await screen.findByText('We could not load the exchange parts right now.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));

    await screen.findByRole('heading', { name: 'iPhone 13 OLED display assembly' });
    expect(mockedListParts).toHaveBeenCalledTimes(2);
  });

  it('shows an empty state when there are no exchange parts', async () => {
    mockedListParts.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText('No exchange parts are listed yet')).toBeInTheDocument();
  });
});
