// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { UploadField, type UploadItem } from './UploadField';

afterEach(cleanup);

interface HarnessProps {
  maxFiles?: number;
  maxBytes?: number;
  initial?: UploadItem[];
}

function Harness({ maxFiles = 3, maxBytes = 5_000_000, initial = [] }: HarnessProps) {
  const [items, setItems] = useState<UploadItem[]>(initial);

  return (
    <UploadField
      id="photos"
      label="Part photos"
      hint="JPEG, PNG or WebP."
      maxFiles={maxFiles}
      maxBytes={maxBytes}
      items={items}
      onAdd={(files) => {
        setItems((previous) => [
          ...previous,
          ...files.map((file, index) => ({
            id: `${file.name}-${previous.length + index}`,
            name: file.name,
            previewUrl: `blob:${file.name}`,
            file,
          })),
        ]);
      }}
      onRemove={(id) => setItems((previous) => previous.filter((item) => item.id !== id))}
    />
  );
}

function makeFile(name: string, type: string, size = 4): File {
  const file = new File(['x'], name, { type });
  if (size !== 4) {
    Object.defineProperty(file, 'size', { value: size });
  }
  return file;
}

describe('UploadField', () => {
  it('accepts valid photos and shows previews', () => {
    render(<Harness />);
    const input = screen.getByLabelText(/add photos/i);

    fireEvent.change(input, {
      target: { files: [makeFile('front.jpg', 'image/jpeg'), makeFile('back.webp', 'image/webp')] },
    });

    expect(screen.getByAltText('Photo preview: front.jpg')).toHaveAttribute('src', 'blob:front.jpg');
    expect(screen.getByAltText('Photo preview: back.webp')).toBeInTheDocument();
    expect(screen.getByText('2 of 3 photos added')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('rejects an oversize file with a specific message', () => {
    const onAdd = vi.fn();
    render(
      <UploadField
        id="photos"
        label="Part photos"
        maxFiles={3}
        maxBytes={1000}
        items={[]}
        onAdd={onAdd}
        onRemove={() => undefined}
      />,
    );

    fireEvent.change(screen.getByLabelText(/add photos/i), {
      target: { files: [makeFile('huge.png', 'image/png', 1200)] },
    });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/huge\.png is too large/i);
    expect(alert).toHaveTextContent(/1,000 bytes|1000 bytes/i);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('rejects a wrong file type with a specific message', () => {
    const onAdd = vi.fn();
    render(
      <UploadField
        id="photos"
        label="Part photos"
        maxFiles={3}
        items={[]}
        onAdd={onAdd}
        onRemove={() => undefined}
      />,
    );

    fireEvent.change(screen.getByLabelText(/add photos/i), {
      target: { files: [makeFile('vector.svg', 'image/svg+xml'), makeFile('clip.gif', 'image/gif')] },
    });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/vector\.svg is not a JPEG, PNG or WebP photo/i);
    expect(alert).toHaveTextContent(/clip\.gif is not a JPEG, PNG or WebP photo/i);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('removes a photo preview', () => {
    const items: UploadItem[] = [
      { id: 'one', name: 'front.jpg', previewUrl: 'blob:front.jpg' },
      { id: 'two', name: 'back.jpg', previewUrl: 'blob:back.jpg' },
    ];
    render(<Harness initial={items} />);

    fireEvent.click(screen.getByRole('button', { name: /remove front\.jpg/i }));

    expect(screen.queryByAltText('Photo preview: front.jpg')).not.toBeInTheDocument();
    expect(screen.getByAltText('Photo preview: back.jpg')).toBeInTheDocument();
    expect(screen.getByText('1 of 3 photos added')).toBeInTheDocument();
  });

  it('enforces the maximum count and disables adding once full', () => {
    render(<Harness maxFiles={2} />);
    const input = screen.getByLabelText(/add photos/i);

    fireEvent.change(input, {
      target: {
        files: [makeFile('a.jpg', 'image/jpeg'), makeFile('b.jpg', 'image/jpeg'), makeFile('c.jpg', 'image/jpeg')],
      },
    });

    expect(screen.getByAltText('Photo preview: a.jpg')).toBeInTheDocument();
    expect(screen.getByAltText('Photo preview: b.jpg')).toBeInTheDocument();
    expect(screen.queryByAltText('Photo preview: c.jpg')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/up to 2 photos/i);
    expect(screen.getByLabelText(/add photos/i)).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /remove a\.jpg/i }));
    expect(screen.getByLabelText(/add photos/i)).not.toBeDisabled();
  });

  it('shows an external error from the server', () => {
    render(
      <UploadField
        id="photos"
        label="Part photos"
        maxFiles={3}
        items={[]}
        onAdd={() => undefined}
        onRemove={() => undefined}
        error="Upload failed. Try again."
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Upload failed. Try again.');
  });
});
