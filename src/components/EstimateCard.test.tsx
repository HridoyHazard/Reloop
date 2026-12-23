// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EstimateCard } from './EstimateCard';

function renderEstimator() {
  return render(
    <MemoryRouter>
      <EstimateCard />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
});

describe('EstimateCard', () => {
  it('starts on the phone screen repair with the 15% student discount applied', () => {
    renderEstimator();

    expect(screen.getByRole('heading', { name: 'What needs fixing?' })).toBeTruthy();
    const repairSelect = screen.getByLabelText('Repair type') as HTMLSelectElement;
    expect(repairSelect.value).toBe('phone-screen');
    expect(screen.getByTestId('estimate-price').textContent).toContain('£50.15');
    expect(screen.getByTestId('estimate-price').textContent).toContain('You save £8.85');
  });

  it('links to booking with the chosen repair and student flag', () => {
    renderEstimator();

    const link = screen.getByRole('link', { name: /book this repair/i });
    expect(link.getAttribute('href')).toBe('/book?repair=phone-screen&student=1');
  });

  it('switches to laptop repairs and updates the quote', () => {
    renderEstimator();

    fireEvent.click(screen.getByRole('button', { name: 'Laptop' }));

    const repairSelect = screen.getByLabelText('Repair type') as HTMLSelectElement;
    expect(repairSelect.value).toBe('laptop-battery');
    // £69 base minus 15% = £58.65
    expect(screen.getByTestId('estimate-price').textContent).toContain('£58.65');
    expect(screen.getByRole('link', { name: /book this repair/i }).getAttribute('href')).toBe(
      '/book?repair=laptop-battery&student=1',
    );
  });

  it('selecting a different repair changes the price', () => {
    renderEstimator();

    fireEvent.change(screen.getByLabelText('Repair type'), { target: { value: 'phone-battery' } });

    // £45 minus 15% = £38.25
    expect(screen.getByTestId('estimate-price').textContent).toContain('£38.25');
    expect(screen.getByRole('link', { name: /book this repair/i }).getAttribute('href')).toBe(
      '/book?repair=phone-battery&student=1',
    );
  });

  it('removes the student discount when the toggle is unticked', () => {
    renderEstimator();

    fireEvent.click(screen.getByLabelText(/i'm a student/i));

    expect(screen.getByTestId('estimate-price').textContent).toContain('£59');
    expect(screen.getByTestId('estimate-price').textContent).toContain('Estimated price');
    expect(screen.getByRole('link', { name: /book this repair/i }).getAttribute('href')).toBe(
      '/book?repair=phone-screen&student=0',
    );
  });
});
