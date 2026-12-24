// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ListingNewPage } from './ListingNewPage';
import {
  createListing,
  deleteImage,
  updateListing,
  uploadImage,
} from '../../lib/api-market';
import { ApiError } from '../../lib/api';
import type { ImageRecord } from '../../types';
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

const mockedCreateListing = vi.mocked(createListing);
const mockedUploadImage = vi.mocked(uploadImage);
const mockedDeleteImage = vi.mocked(deleteImage);
const mockedUpdateListing = vi.mocked(updateListing);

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

function renderNew() {
  return render(
    <MemoryRouter initialEntries={['/market/new']}>
      <Routes>
        <Route path="/market/new" element={<ListingNewPage />} />
        <Route path="/market/:id" element={<DetailProbe />} />
        <Route path="/market" element={<p>Marketplace</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const IMAGE_RECORD: ImageRecord = {
  id: 'img-new',
  width: 1200,
  height: 900,
  mime: 'image/jpeg',
  bytes: 4,
  purpose: 'listing',
  visibility: 'public',
  createdAt: '2026-12-24T10:00:00.000Z',
};

function fillPartDetails() {
  fireEvent.change(screen.getByLabelText('Listing title'), {
    target: { value: 'iPhone 13 OLED screen' },
  });
  fireEvent.change(screen.getByLabelText('Part category'), { target: { value: 'phone' } });
  fireEvent.change(screen.getByLabelText('Brand'), { target: { value: 'Apple' } });
  fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'iPhone 13' } });
}

async function addPhoto() {
  fireEvent.change(screen.getByLabelText(/Add photos/i), {
    target: { files: [new File(['abcd'], 'screen.jpg', { type: 'image/jpeg' })] },
  });
  expect(await screen.findByAltText('Photo preview: screen.jpg')).toBeInTheDocument();
}

function fillConditionAndPrice(price = '85') {
  fireEvent.change(screen.getByLabelText('Condition'), { target: { value: 'good' } });
  fireEvent.change(screen.getByLabelText('Price (£)'), { target: { value: price } });
  fireEvent.change(screen.getByLabelText('Description'), {
    target: { value: 'Genuine pull, tested before removal and works perfectly.' },
  });
  fireEvent.change(screen.getByLabelText('Disclosed defects or wear'), {
    target: { value: 'Small scratch on the top edge.' },
  });
  fireEvent.change(screen.getByLabelText(/Compatibility/i), {
    target: { value: 'iPhone 13' },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mockedUploadImage.mockResolvedValue(IMAGE_RECORD);
  mockedDeleteImage.mockResolvedValue(undefined);
  mockedCreateListing.mockResolvedValue(makeListing({ id: 'l-new' }));
  mockedUpdateListing.mockResolvedValue(makeListing({ id: 'l-1' }));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ListingNewPage', () => {
  it('validates the first step with a linked error summary and stays on the step', async () => {
    renderNew();

    expect(screen.getByRole('heading', { name: 'What are you selling?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getAllByText('Title must be at least 3 characters').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Choose a part category').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Enter the brand').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Enter the model').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Listing title')).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.getByRole('heading', { name: 'What are you selling?' }),
    ).toBeInTheDocument();
  });

  it('walks through four steps, uploads a real photo and publishes the listing', async () => {
    renderNew();

    fillPartDetails();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(
      screen.getByRole('heading', { name: 'Add real photos of the actual part' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Your listing photos are public\./i)).toBeInTheDocument();

    // No photo yet blocks the next step.
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getAllByText('Add at least one photo of the actual part').length).toBeGreaterThan(0);

    await addPhoto();
    await waitFor(() =>
      expect(mockedUploadImage).toHaveBeenCalledWith(expect.any(File), 'listing'),
    );
    expect(screen.getByText('1 of 6 photos added')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(
      screen.getByRole('heading', { name: 'Condition, price and defects' }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Condition'), { target: { value: 'good' } });
    fireEvent.change(screen.getByLabelText('Price (£)'), { target: { value: 'not-a-price' } });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Genuine pull, tested before removal and works perfectly.' },
    });
    fireEvent.change(screen.getByLabelText('Disclosed defects or wear'), {
      target: { value: 'Small scratch on the top edge.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getAllByText('Enter your price like 85 or 129.99').length).toBeGreaterThan(0);
    expect(
      screen.getByRole('heading', { name: 'Condition, price and defects' }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Price (£)'), { target: { value: '85' } });
    fireEvent.change(screen.getByLabelText(/Compatibility/i), {
      target: { value: 'iPhone 13' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByRole('heading', { name: 'Review and publish' })).toBeInTheDocument();
    expect(screen.getAllByText('£85').length).toBeGreaterThan(0);
    expect(screen.getAllByText('iPhone 13 OLED screen').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Publish listing' }));

    await waitFor(() =>
      expect(mockedCreateListing).toHaveBeenCalledWith({
        title: 'iPhone 13 OLED screen',
        category: 'phone',
        brand: 'Apple',
        model: 'iPhone 13',
        condition: 'good',
        pricePence: 8500,
        description: 'Genuine pull, tested before removal and works perfectly.',
        defects: 'Small scratch on the top edge.',
        compatibility: 'iPhone 13',
        imageIds: ['img-new'],
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Detail probe' })).toBeInTheDocument();
    expect(
      screen.getByText('Listing "iPhone 13 OLED screen" is live on the used parts marketplace.'),
    ).toBeInTheDocument();
  });

  it('removes an uploaded photo and calls deleteImage', async () => {
    renderNew();
    fillPartDetails();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await addPhoto();

    fireEvent.click(screen.getByRole('button', { name: 'Remove screen.jpg' }));
    await waitFor(() => expect(mockedDeleteImage).toHaveBeenCalledWith('img-new'));
    expect(screen.getByText('0 of 6 photos added')).toBeInTheDocument();
  });

  it('shows an upload error without losing the rest of the form', async () => {
    mockedUploadImage.mockRejectedValue(
      new ApiError('Upload a JPEG, PNG or WebP photo.', 422, 'invalid_upload'),
    );
    renderNew();
    fillPartDetails();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.change(screen.getByLabelText(/Add photos/i), {
      target: { files: [new File(['<svg/>'], 'fake.jpg', { type: 'image/jpeg' })] },
    });

    expect(await screen.findByText('Upload a JPEG, PNG or WebP photo.')).toBeInTheDocument();
    expect(screen.getByText(/Your listing photos are public\./i)).toBeInTheDocument();
  });

  it('maps server validation errors back to the owning step', async () => {
    mockedCreateListing.mockRejectedValue(
      new ApiError('Please check the highlighted details and try again.', 422, 'validation_error', [
        { field: 'pricePence', message: 'Price must be £2,000 or less' },
      ]),
    );
    renderNew();
    fillPartDetails();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await addPhoto();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fillConditionAndPrice('85');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publish listing' }));

    expect((await screen.findAllByText('Price must be £2,000 or less')).length).toBeGreaterThan(0);
    expect(
      screen.getByRole('heading', { name: 'Condition, price and defects' }),
    ).toBeInTheDocument();
  });
});
