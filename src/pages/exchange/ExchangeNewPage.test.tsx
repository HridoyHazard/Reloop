// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { ExchangeNewPage } from './ExchangeNewPage';
import { createExchangeRequest, estimateTradeIn, listParts } from '../../lib/api-exchange';
import { deleteImage, uploadImage } from '../../lib/api-market';
import { ApiError } from '../../lib/api';
import { makePart, makeTradeIn } from './test-fixtures';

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

vi.mock('../../lib/api-market', () => ({
  uploadImage: vi.fn(),
  deleteImage: vi.fn(),
}));

vi.mock('../../lib/auth', () => ({
  useAuth: () => ({
    user: {
      id: 'u-1',
      displayName: 'Ada Lovelace',
      email: 'ada@ucl.ac.uk',
      phone: '07700 900123',
      role: 'student',
    },
    loading: false,
    isAdmin: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    register: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const mockedListParts = vi.mocked(listParts);
const mockedEstimate = vi.mocked(estimateTradeIn);
const mockedCreate = vi.mocked(createExchangeRequest);
const mockedUpload = vi.mocked(uploadImage);
const mockedDelete = vi.mocked(deleteImage);

const ESTIMATE = { estimatePence: 4100, currency: 'GBP', indicative: true };

const IMAGE = {
  id: 'img-1',
  width: 10,
  height: 10,
  mime: 'image/jpeg',
  bytes: 16,
  purpose: 'tradein' as const,
  visibility: 'private' as const,
  createdAt: '2026-12-20T12:00:00.000Z',
};

function RequestDetailRoute() {
  const { id } = useParams();
  const location = useLocation();
  const state = location.state as { notice?: string } | null;
  return (
    <>
      <h1>Request detail {id}</h1>
      <p>{state?.notice}</p>
    </>
  );
}

function renderPage(entry = '/exchange/new?part=iphone-13-oled-display') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/exchange/new" element={<ExchangeNewPage />} />
        <Route path="/account/exchanges/:id" element={<RequestDetailRoute />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function waitForSelectedPart() {
  await waitFor(() => {
    expect(screen.getByLabelText('Replacement exchange part')).toHaveValue('iphone-13-oled-display');
  });
}

function fillOldPart() {
  fireEvent.change(screen.getByLabelText('Old part category'), { target: { value: 'phone' } });
  fireEvent.change(screen.getByLabelText('Old part condition'), { target: { value: 'good' } });
  fireEvent.change(screen.getByLabelText('Old part brand'), { target: { value: 'Apple' } });
  fireEvent.change(screen.getByLabelText('Old part model'), { target: { value: 'iPhone 13' } });
  fireEvent.change(screen.getByLabelText('Age of the old part (months)'), { target: { value: '24' } });
  fireEvent.change(screen.getByLabelText('Faults or wear'), {
    target: { value: 'Hairline crack in the top corner.' },
  });
}

async function uploadOnePhoto() {
  const file = new File(['fake-image-bytes'], 'old-part.jpg', { type: 'image/jpeg' });
  fireEvent.change(screen.getByLabelText('Add photos'), { target: { files: [file] } });
  await screen.findByAltText('Photo preview: old-part.jpg');
  return file;
}

async function reachStep3() {
  await waitForSelectedPart();
  fillOldPart();
  fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
  await screen.findByRole('heading', { name: 'Add real photos of your old part' });
  await uploadOnePhoto();
  fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
  await screen.findByRole('heading', { name: 'How should we collect it?' });
  fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
  await screen.findByRole('heading', { name: 'Check everything over.' });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ExchangeNewPage', () => {
  it('validates step 1 before continuing', async () => {
    mockedListParts.mockResolvedValue([makePart()]);
    renderPage();
    await waitForSelectedPart();

    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    expect(screen.getByRole('heading', { name: /There is a problem/ })).toBeInTheDocument();
    expect(screen.getAllByText('Choose a part category').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Enter the brand of your old part').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Enter the model of your old part').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Enter how old the part is').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Describe any faults or write "none"').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Old part brand')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('heading', { name: 'What are you trading in?' })).toBeInTheDocument();

    fillOldPart();
    expect(screen.queryByText('Choose a part category')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(
      await screen.findByRole('heading', { name: 'Add real photos of your old part' }),
    ).toBeInTheDocument();
  });

  it('clears the preselected part when it is not in the loaded list', async () => {
    mockedListParts.mockResolvedValue([makePart({ slug: 'different-part' })]);
    renderPage('/exchange/new?part=iphone-13-oled-display');

    await waitFor(() => {
      expect(screen.getByLabelText('Replacement exchange part')).toHaveValue('');
    });
  });

  it('requires at least one real photo on step 2 and uploads private trade-in photos', async () => {
    mockedListParts.mockResolvedValue([makePart()]);
    mockedUpload.mockResolvedValue(IMAGE);
    mockedDelete.mockResolvedValue(undefined);
    renderPage();
    await waitForSelectedPart();
    fillOldPart();
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    await screen.findByRole('heading', { name: 'Add real photos of your old part' });

    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.getAllByText('Add at least one photo of your old part').length).toBeGreaterThan(0);
    expect(mockedUpload).not.toHaveBeenCalled();

    const file = await uploadOnePhoto();
    expect(mockedUpload).toHaveBeenCalledWith(file, 'tradein');
    expect(screen.getByText('1 of 8 photos added')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove old-part.jpg' }));
    await waitFor(() => expect(mockedDelete).toHaveBeenCalledWith('img-1'));
    expect(screen.queryByAltText('Photo preview: old-part.jpg')).not.toBeInTheDocument();
  });

  it('shows an upload error from the server and keeps the form usable', async () => {
    mockedListParts.mockResolvedValue([makePart()]);
    mockedUpload.mockRejectedValue(
      new ApiError('That file is not a real JPEG, PNG or WebP image.', 422, 'invalid_upload'),
    );
    renderPage();
    await waitForSelectedPart();
    fillOldPart();
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    await screen.findByRole('heading', { name: 'Add real photos of your old part' });

    const file = new File(['not-an-image'], 'broken.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Add photos'), { target: { files: [file] } });

    expect(
      await screen.findByText('That file is not a real JPEG, PNG or WebP image.'),
    ).toBeInTheDocument();
    expect(screen.getByText('0 of 8 photos added')).toBeInTheDocument();
  });

  it('completes the four-step flow, confirms the estimate and submits the request', async () => {
    mockedListParts.mockResolvedValue([makePart()]);
    mockedUpload.mockResolvedValue(IMAGE);
    mockedEstimate.mockResolvedValue(ESTIMATE);
    mockedCreate.mockResolvedValue(makeTradeIn({ id: 'req-1', reference: 'EX-1234ABCD' }));
    renderPage();
    await waitForSelectedPart();
    fillOldPart();
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    await screen.findByRole('heading', { name: 'Add real photos of your old part' });
    await uploadOnePhoto();
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    await screen.findByRole('heading', { name: 'How should we collect it?' });
    expect(screen.getByLabelText('Your name')).toHaveValue('Ada Lovelace');
    expect(screen.getByLabelText('Email address')).toHaveValue('ada@ucl.ac.uk');
    expect(screen.getByLabelText('Phone number')).toHaveValue('07700 900123');

    // Choose tracked postage and check the address requirement.
    fireEvent.click(screen.getByRole('button', { name: /Tracked postage/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.getAllByText('Enter the address where the part is kept').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Enter a valid postcode').length).toBeGreaterThan(0);
    expect(mockedEstimate).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Address'), { target: { value: '12 Example Road' } });
    fireEvent.change(screen.getByLabelText('Postcode'), { target: { value: 'E1 6AN' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    await screen.findByRole('heading', { name: 'Check everything over.' });
    expect(mockedEstimate).toHaveBeenCalledWith({
      category: 'phone',
      condition: 'good',
      ageMonths: 24,
      brand: 'Apple',
      partPricePence: 12900,
    });

    // Review step sums the breakdown from the confirmed estimate: 129 - 41 + 3.49 = 91.49.
    const breakdown = screen
      .getByRole('heading', { name: 'Indicative exchange breakdown' })
      .closest('section') as HTMLElement;
    expect(breakdown).toBeTruthy();
    expect(breakdown.textContent).toContain('£129');
    expect(breakdown.textContent).toContain('−£41');
    expect(breakdown.textContent).toContain('£3.49');
    expect(breakdown.textContent).toContain('£91.49');
    expect(screen.getByText('1 photo added. Private to you and the ReLoop assessor.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Submit exchange request/i }));

    await screen.findByRole('heading', { name: 'Request detail req-1' });
    expect(mockedCreate).toHaveBeenCalledWith({
      partSlug: 'iphone-13-oled-display',
      oldPart: {
        category: 'phone',
        brand: 'Apple',
        model: 'iPhone 13',
        condition: 'good',
        ageMonths: 24,
        specs: '',
        defects: 'Hairline crack in the top corner.',
      },
      imageIds: ['img-1'],
      contact: { name: 'Ada Lovelace', email: 'ada@ucl.ac.uk', phone: '07700 900123' },
      fulfilment: 'postage',
      addressLine: '12 Example Road',
      postcode: 'E1 6AN',
    });
    expect(
      screen.getByText(/Exchange request EX-1234ABCD submitted\. We'll review your photos/),
    ).toBeInTheDocument();
  });

  it('uses collection by default and has no postage on the review breakdown', async () => {
    mockedListParts.mockResolvedValue([makePart()]);
    mockedUpload.mockResolvedValue(IMAGE);
    mockedEstimate.mockResolvedValue(ESTIMATE);
    renderPage();
    await reachStep3();

    const breakdown = screen
      .getByRole('heading', { name: 'Indicative exchange breakdown' })
      .closest('section') as HTMLElement;
    expect(breakdown.textContent).toContain('£88');
    expect(breakdown.textContent).not.toContain('£91.49');
    expect(screen.queryByLabelText('Address')).not.toBeInTheDocument();
  });

  it('stays on handover and shows an error when the estimate request fails', async () => {
    mockedListParts.mockResolvedValue([makePart()]);
    mockedUpload.mockResolvedValue(IMAGE);
    mockedEstimate.mockRejectedValue(
      new ApiError("We couldn't estimate that part. Check the details and try again.", 422, 'invalid_estimate'),
    );
    renderPage();
    await waitForSelectedPart();
    fillOldPart();
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    await screen.findByRole('heading', { name: 'Add real photos of your old part' });
    await uploadOnePhoto();
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    await screen.findByRole('heading', { name: 'How should we collect it?' });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    expect(
      await screen.findByText("We couldn't estimate that part. Check the details and try again."),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'How should we collect it?' })).toBeInTheDocument();
  });

  it('maps a 422 invalid_images error back to the photos step', async () => {
    mockedListParts.mockResolvedValue([makePart()]);
    mockedUpload.mockResolvedValue(IMAGE);
    mockedEstimate.mockResolvedValue(ESTIMATE);
    mockedCreate.mockRejectedValue(
      new ApiError('Some of those photos are missing or not yours.', 422, 'invalid_images', [
        {
          field: 'imageIds',
          message: 'Some of those photos are missing or not yours. Upload your old-part photos again.',
        },
      ]),
    );
    renderPage();
    await reachStep3();

    fireEvent.click(screen.getByRole('button', { name: /Submit exchange request/i }));

    expect(
      (await screen.findAllByText(
        'Some of those photos are missing or not yours. Upload your old-part photos again.',
      )).length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Add real photos of your old part' })).toBeInTheDocument();
  });

  it('allows editing a previous step from the review step', async () => {
    mockedListParts.mockResolvedValue([makePart()]);
    mockedUpload.mockResolvedValue(IMAGE);
    mockedEstimate.mockResolvedValue(ESTIMATE);
    renderPage();
    await reachStep3();

    fireEvent.click(screen.getByRole('button', { name: 'Edit old part details' }));
    expect(screen.getByRole('heading', { name: 'What are you trading in?' })).toBeInTheDocument();
    expect(screen.getByLabelText('Old part brand')).toHaveValue('Apple');
  });

  it('recovers when exchange parts fail to load', async () => {
    mockedListParts.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([makePart()]);
    renderPage('/exchange/new');
    expect(await screen.findByText(/We could not load the exchange parts/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    await waitFor(() => {
      expect(screen.getByText('iPhone 13 OLED display assembly — £129')).toBeInTheDocument();
    });
    expect(mockedListParts).toHaveBeenCalledTimes(2);
  });
});
