// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { PhotoGallery } from './PhotoGallery';

afterEach(cleanup);

const IMAGES = [
  { id: 'a', src: '/api/images/a', alt: 'Phone back' },
  { id: 'b', src: '/api/images/b', alt: 'Phone screen' },
  { id: 'c', src: '/api/images/c', alt: 'Phone port' },
];

describe('PhotoGallery', () => {
  it('renders thumbnails and switches the main image on click', () => {
    render(<PhotoGallery images={IMAGES} title="Pixel 8" />);

    expect(screen.getByRole('img', { name: 'Phone back' })).toBeInTheDocument();
    const thumbs = screen.getAllByRole('button', { name: /show photo/i });
    expect(thumbs).toHaveLength(3);
    expect(thumbs[0]).toHaveAttribute('aria-pressed', 'true');
    expect(thumbs[1]).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Photo 1 of 3')).toBeInTheDocument();

    fireEvent.click(thumbs[1]);

    expect(screen.getByRole('img', { name: 'Phone screen' })).toBeInTheDocument();
    expect(thumbs[1]).toHaveAttribute('aria-pressed', 'true');
    expect(thumbs[0]).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Photo 2 of 3')).toBeInTheDocument();
  });

  it('moves selection with arrow keys and wraps at the ends', () => {
    render(<PhotoGallery images={IMAGES} title="Pixel 8" />);
    const first = screen.getAllByRole('button', { name: /show photo/i })[0];
    first.focus();

    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(screen.getByRole('img', { name: 'Phone screen' })).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('button', { name: /show photo 2/i }), { key: 'ArrowRight' });
    expect(screen.getByRole('img', { name: 'Phone port' })).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('button', { name: /show photo 3/i }), { key: 'ArrowRight' });
    expect(screen.getByRole('img', { name: 'Phone back' })).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('button', { name: /show photo 1/i }), { key: 'ArrowLeft' });
    expect(screen.getByRole('img', { name: 'Phone port' })).toBeInTheDocument();
  });

  it('falls back to the real-photo placeholder when an image fails to load', () => {
    render(<PhotoGallery images={IMAGES} title="Pixel 8" />);

    fireEvent.error(screen.getByRole('img', { name: 'Phone back' }));

    expect(screen.getByText('No real product photo available.')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Phone back' })).not.toBeInTheDocument();
  });

  it('shows the placeholder and no zoom action when there are no photos', () => {
    render(<PhotoGallery images={[]} title="Pixel 8" />);

    expect(screen.getByText('No real product photo available.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /zoom/i })).not.toBeInTheDocument();
  });

  it('opens a zoom dialog, navigates, traps focus and restores it on close', () => {
    render(<PhotoGallery images={IMAGES} title="Pixel 8" />);
    const zoomButton = screen.getByRole('button', { name: /zoom photo/i });
    zoomButton.focus();
    fireEvent.click(zoomButton);

    const dialog = screen.getByRole('dialog', { name: /enlarged photo/i });
    expect(dialog).toBeInTheDocument();
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.click(within(dialog).getByRole('button', { name: /next photo/i }));
    expect(within(dialog).getByRole('img', { name: 'Phone screen' })).toBeInTheDocument();

    const focusables = within(dialog)
      .getAllByRole('button')
      .filter((button) => !button.hasAttribute('disabled'));

    const last = focusables[focusables.length - 1];
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(focusables[0]);

    focusables[0].focus();
    fireEvent.keyDown(focusables[0], { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(focusables[focusables.length - 1]);

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(zoomButton);
  });

  it('closes the zoom dialog with the close button and keeps the active photo', () => {
    render(<PhotoGallery images={IMAGES} title="Pixel 8" />);
    fireEvent.click(screen.getByRole('button', { name: /zoom photo/i }));
    const dialog = screen.getByRole('dialog', { name: /enlarged photo/i });
    fireEvent.click(within(dialog).getByRole('button', { name: /show photo 2/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: /close zoom/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Phone screen' })).toBeInTheDocument();
  });
});
