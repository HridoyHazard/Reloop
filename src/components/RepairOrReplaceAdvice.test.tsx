// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RepairOrReplaceAdvice } from './RepairOrReplaceAdvice';

afterEach(cleanup);

function renderAdvice(props: Partial<Parameters<typeof RepairOrReplaceAdvice>[0]>) {
  return render(
    <MemoryRouter>
      <RepairOrReplaceAdvice repairId="phone-screen" isStudent device={{}} {...props} />
    </MemoryRouter>,
  );
}

describe('RepairOrReplaceAdvice', () => {
  it('suggests a tested exchange part with an indicative credit for an expensive repair', () => {
    renderAdvice({ repairId: 'phone-screen', isStudent: true });

    const region = screen.getByRole('region', { name: 'Repair or replace?' });
    expect(region).toHaveTextContent('Screen replacement £50.15');
    expect(region).toHaveTextContent('iPhone 13 OLED display assembly');
    expect(region).toHaveTextContent('£129');
    expect(region).toHaveTextContent('£32');
    expect(region).toHaveTextContent('Estimated after credit');
    expect(region).toHaveTextContent('£97');
    expect(region).toHaveTextContent('£3.49 tracked postage');
    expect(region).toHaveTextContent(/indicative credit only/i);

    expect(screen.getByRole('link', { name: /see this exchange part/i })).toHaveAttribute(
      'href',
      '/exchange/parts/iphone-13-oled-display',
    );
    expect(screen.getByRole('link', { name: /trade in your old part/i })).toHaveAttribute(
      'href',
      '/exchange/new?part=iphone-13-oled-display',
    );
  });

  it('renders nothing for a cheap repair', () => {
    const { container } = renderAdvice({ repairId: 'phone-battery', isStudent: true });
    expect(container).toBeEmptyDOMElement();
  });

  it('suggests a matching exchange part for an expensive laptop repair without student discount', () => {
    // Laptop battery £69 standard is above the £50 threshold.
    const { container } = renderAdvice({
      repairId: 'laptop-battery',
      isStudent: false,
      device: { brand: 'Apple' },
    });
    expect(container).not.toBeEmptyDOMElement();
    expect(screen.getByRole('region', { name: 'Repair or replace?' })).toHaveTextContent(
      'MacBook Air M1 battery',
    );
    expect(screen.getByRole('link', { name: /see this exchange part/i })).toHaveAttribute(
      'href',
      '/exchange/parts/macbook-air-m1-battery',
    );
  });

  it('matches the student device brand and model when known', () => {
    renderAdvice({
      repairId: 'phone-screen',
      isStudent: true,
      device: { brand: 'Samsung', model: 'Galaxy S22' },
    });

    expect(screen.getByRole('link', { name: /see this exchange part/i })).toHaveAttribute(
      'href',
      '/exchange/parts/galaxy-s22-amoled',
    );
    expect(screen.getByTestId('repair-or-replace')).toHaveTextContent('£109');
  });

  it('offers a credit toward an upgrade when no exchange part matches the device', () => {
    renderAdvice({
      repairId: 'phone-back-glass',
      isStudent: false,
      device: { brand: 'Pixel' },
    });

    const region = screen.getByRole('region', { name: 'Repair or replace?' });
    expect(region).toHaveTextContent('Back glass replacement £55');
    expect(region).toHaveTextContent('£32');
    expect(screen.queryByRole('link', { name: /see this exchange part/i })).toBeNull();
    expect(screen.getByRole('link', { name: /browse exchange parts/i })).toHaveAttribute(
      'href',
      '/exchange/parts',
    );
    expect(screen.getByRole('link', { name: /start a trade-in/i })).toHaveAttribute(
      'href',
      '/exchange/new?category=phone&repair=phone-back-glass',
    );
  });

  it('renders a compact summary variant for the booking sidebar', () => {
    renderAdvice({ repairId: 'phone-screen', isStudent: true, variant: 'summary' });

    const region = screen.getByRole('region', { name: 'Repair or replace?' });
    expect(region).toHaveTextContent('Exchange from £129');
    expect(region).toHaveTextContent('estimated £97 after credit');
    expect(screen.getByRole('link', { name: /trade in and upgrade/i })).toHaveAttribute(
      'href',
      '/exchange/new?part=iphone-13-oled-display',
    );
    expect(screen.getByRole('link', { name: /see this exchange part/i })).toHaveAttribute(
      'href',
      '/exchange/parts/iphone-13-oled-display',
    );
  });
});
