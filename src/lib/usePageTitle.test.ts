// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { usePageTitle } from './usePageTitle';

afterEach(() => {
  cleanup();
  document.title = '';
});

describe('usePageTitle', () => {
  it('sets the document title and updates it when the title changes', () => {
    const { rerender } = renderHook(({ title }) => usePageTitle(title), {
      initialProps: { title: 'Services — ReLoop Tech' },
    });
    expect(document.title).toBe('Services — ReLoop Tech');

    rerender({ title: 'Book a repair — ReLoop Tech' });
    expect(document.title).toBe('Book a repair — ReLoop Tech');
  });
});
