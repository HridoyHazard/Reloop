// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ListingEditPage } from './ListingEditPage';
import { deleteImage, listMyListings, updateListing } from '../../lib/api-market';
import { makeListing } from './test-fixtures';

vi.mock('../../lib/api-market', () => ({
  getListing: vi.fn(),
  listMyListings: vi.fn(),
  createListing: vi.fn(),
  updateListing: vi.fn(),
  uploadImage: vi.fn(),
  deleteImage: vi.fn(),
  reportListing: vi.fn(),
}));

const mockedListMyListings = vi.mocked(listMyListings);
const mockedUpdateListing = vi.mocked(updateListing);
const mockedDeleteImage = vi.mocked(deleteImage);

function DetailProbe() {
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice ?? '';
  return (
    <div>
      <h1>Detail probe</h1>
      <p>{notice}</p>
    </div>
  );
}

function renderEdit(id = 'l-1') {
  return render(
    <MemoryRouter initialEntries={[`/market/${id}/edit`]}>
      <Routes>
        <Route path="/market/:id/edit" element={<ListingEditPage />} />
        <Route path="/market/:id" element={<DetailProbe />} />
        <Route path="/market" element={<p>Marketplace</p>} />
        <Route path="/account/listings" element={<p>My listings page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mockedListMyListings.mockResolvedValue([makeListing()]);
  mockedUpdateListing.mockResolvedValue(makeListing({ title: 'iPhone 13 OLED screen — tested' }));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ListingEditPage', () => {
  it('loads the owner listing into the shared steps and saves changes', async () => {
    renderEdit();

    expect(await screen.findByRole('heading', { name: 'Edit your listing.' })).toBeInTheDocument();
    expect(screen.getByLabelText('Listing title')).toHaveValue('iPhone 13 OLED screen');

    fireEvent.change(screen.getByLabelText('Listing title'), {
      target: { value: 'iPhone 13 OLED screen — tested' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('1 of 6 photos added')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByLabelText('Price (£)')).toHaveValue('85');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByRole('heading', { name: 'Review and publish' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(mockedUpdateListing).toHaveBeenCalledWith('l-1', {
        title: 'iPhone 13 OLED screen — tested',
        category: 'phone',
        brand: 'Apple',
        model: 'iPhone 13',
        condition: 'good',
        pricePence: 8500,
        description: 'Genuine pull, tested before removal.',
        defects: 'Small scratch on the top edge.',
        compatibility: 'iPhone 13',
        imageIds: ['img-1'],
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Detail probe' })).toBeInTheDocument();
    expect(
      screen.getByText('Listing "iPhone 13 OLED screen — tested" updated. Your changes are live.'),
    ).toBeInTheDocument();
  });

  it('shows 404 for a listing owned by someone else', async () => {
    mockedListMyListings.mockResolvedValue([makeListing({ id: 'other-listing' })]);
    renderEdit();

    expect(await screen.findByText("We couldn't find that listing")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My listings' })).toHaveAttribute(
      'href',
      '/account/listings',
    );
    expect(screen.queryByLabelText('Listing title')).not.toBeInTheDocument();
  });

  it('blocks editing a sold listing with an explanation', async () => {
    mockedListMyListings.mockResolvedValue([makeListing({ status: 'sold' })]);
    renderEdit();

    expect(await screen.findByText("Sold listings can't be edited.")).toBeInTheDocument();
    expect(screen.getByText(/has been sold\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('blocks editing a reserved listing with an explanation', async () => {
    mockedListMyListings.mockResolvedValue([makeListing({ status: 'reserved' })]);
    renderEdit();

    expect(
      await screen.findByText("This listing is reserved while a buyer pays, so it can't be edited."),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('blocks editing a removed listing and shows the moderation reason', async () => {
    mockedListMyListings.mockResolvedValue([
      makeListing({
        status: 'removed',
        moderation: {
          state: 'removed',
          reason: 'Misleading photos',
          by: 'admin-1',
          at: '2026-12-23T10:00:00.000Z',
        },
      }),
    ]);
    renderEdit();

    expect(await screen.findByText("Removed listings can't be edited.")).toBeInTheDocument();
    expect(screen.getByText(/Reason: Misleading photos/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('retries after a loading error', async () => {
    mockedListMyListings
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([makeListing()]);
    renderEdit();

    expect(await screen.findByText(/We could not load this listing/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    expect(await screen.findByRole('heading', { name: 'Edit your listing.' })).toBeInTheDocument();
    expect(mockedListMyListings).toHaveBeenCalledTimes(2);
  });

  it('defers deleting a removed saved photo until the edit succeeds', async () => {
    mockedListMyListings.mockResolvedValue([
      makeListing({ imageIds: ['img-1', 'img-2'] }),
    ]);
    mockedUpdateListing.mockResolvedValue(makeListing({ imageIds: ['img-1'] }));
    mockedDeleteImage.mockResolvedValue(undefined);
    renderEdit();

    expect(await screen.findByRole('heading', { name: 'Edit your listing.' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Listing photo 2' }));
    expect(mockedDeleteImage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(mockedUpdateListing).toHaveBeenCalledWith(
        'l-1',
        expect.objectContaining({ imageIds: ['img-1'] }),
      ),
    );
    await waitFor(() => expect(mockedDeleteImage).toHaveBeenCalledWith('img-2'));
    expect(mockedDeleteImage).not.toHaveBeenCalledWith('img-1');
  });
});
