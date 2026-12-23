// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FilterBar } from './FilterBar';

afterEach(cleanup);

describe('FilterBar', () => {
  it('renders active filter chips and removes one by key', () => {
    const onRemove = vi.fn();
    render(
      <FilterBar
        activeFilters={[
          { key: 'category', label: 'Category: Phone' },
          { key: 'condition', label: 'Condition: Good' },
        ]}
        onRemoveFilter={onRemove}
        onClearAll={() => undefined}
        resultCount={4}
        resultNoun="part"
      >
        <p>Filter controls</p>
      </FilterBar>,
    );

    expect(screen.getByText('Category: Phone')).toBeInTheDocument();
    expect(screen.getByText('Condition: Good')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /remove filter: category: phone/i }));
    expect(onRemove).toHaveBeenCalledWith('category');
  });

  it('clears every filter and hides the clear action when none are active', () => {
    const onClearAll = vi.fn();
    const { rerender } = render(
      <FilterBar
        activeFilters={[{ key: 'brand', label: 'Brand: Apple' }]}
        onRemoveFilter={() => undefined}
        onClearAll={onClearAll}
        resultCount={1}
        resultNoun="listing"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(onClearAll).toHaveBeenCalledTimes(1);

    rerender(
      <FilterBar
        activeFilters={[]}
        onRemoveFilter={() => undefined}
        onClearAll={onClearAll}
        resultCount={0}
        resultNoun="listing"
      />,
    );

    expect(screen.queryByRole('button', { name: /clear filters/i })).not.toBeInTheDocument();
  });

  it('announces the result count politely with correct pluralisation', () => {
    const { rerender } = render(
      <FilterBar
        activeFilters={[]}
        onRemoveFilter={() => undefined}
        onClearAll={() => undefined}
        resultCount={0}
        resultNoun="listing"
      />,
    );

    const count = screen.getByText('0 listings found');
    expect(count).toHaveAttribute('aria-live', 'polite');

    rerender(
      <FilterBar
        activeFilters={[]}
        onRemoveFilter={() => undefined}
        onClearAll={() => undefined}
        resultCount={1}
        resultNoun="listing"
      />,
    );
    expect(screen.getByText('1 listing found')).toBeInTheDocument();

    rerender(
      <FilterBar
        activeFilters={[]}
        onRemoveFilter={() => undefined}
        onClearAll={() => undefined}
        resultCount={12}
        resultNoun="part"
      />,
    );
    expect(screen.getByText('12 parts found')).toBeInTheDocument();
  });

  it('toggles the collapsible filter panel with an accessible disclosure button', () => {
    render(
      <FilterBar
        activeFilters={[{ key: 'condition', label: 'Condition: Good' }]}
        onRemoveFilter={() => undefined}
        onClearAll={() => undefined}
        resultCount={3}
        resultNoun="listing"
      >
        <label htmlFor="sort">Sort</label>
        <select id="sort">
          <option value="newest">Newest</option>
        </select>
      </FilterBar>,
    );

    const toggle = screen.getByRole('button', { name: /filters/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const panel = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    expect(panel).not.toBeNull();
    expect(panel).toHaveClass('is-open');
    expect(screen.getByLabelText('Sort')).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });
});
