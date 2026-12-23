// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SelectField, TextAreaField, TextField } from './Field';
import { ErrorSummary } from './ErrorSummary';
import type { FieldError } from '../types';

afterEach(() => {
  cleanup();
});

describe('Field components', () => {
  it('associates a label, hint and error with the input', () => {
    render(
      <TextField
        id="field-email"
        label="Email address"
        hint="We send your confirmation here."
        error="Enter a valid email address"
        defaultValue=""
        optional
      />,
    );

    const input = screen.getByLabelText(/email address/i);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('field-email-hint field-email-error');
    expect(screen.getByText('Enter a valid email address')).toBeTruthy();
    expect(screen.getByText('Optional')).toBeTruthy();
  });

  it('does not mark a valid field as invalid', () => {
    render(<TextField id="field-firstName" label="First name" />);

    const input = screen.getByLabelText('First name');
    expect(input.getAttribute('aria-invalid')).toBeNull();
    expect(input.getAttribute('aria-describedby')).toBeNull();
  });

  it('links select and textarea fields to their errors', () => {
    render(
      <>
        <SelectField id="field-brand" label="Brand" error="Choose your device brand">
          <option value="">Select brand</option>
        </SelectField>
        <TextAreaField id="field-notes" label="Notes" error="Keep notes under 1,000 characters" optional />
      </>,
    );

    expect(screen.getByLabelText('Brand').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText('Brand').getAttribute('aria-describedby')).toBe('field-brand-error');
    expect(screen.getByLabelText(/notes/i).getAttribute('aria-describedby')).toBe('field-notes-error');
  });
});

describe('ErrorSummary', () => {
  const errors: FieldError[] = [
    { field: 'email', message: 'Enter a valid email address', targetId: 'field-email' },
    { field: 'postcode', message: 'Enter a valid postcode', targetId: 'field-postcode' },
  ];

  it('renders nothing when there are no errors', () => {
    const { container } = render(<ErrorSummary errors={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders a focusable summary listing each error and moves focus to it', () => {
    render(<ErrorSummary errors={errors} />);

    const summary = screen.getByRole('group', { name: /there is a problem/i });
    expect(summary).toBe(document.activeElement);
    expect(summary.querySelectorAll('a')).toHaveLength(2);
    expect(screen.getByText('2 things need checking')).toBeTruthy();
  });

  it('moves focus to the linked field when an error link is clicked', () => {
    render(
      <>
        <ErrorSummary errors={errors} />
        <input id="field-email" aria-label="Email" />
      </>,
    );

    const emailInput = document.getElementById('field-email')!;
    emailInput.scrollIntoView = () => {};
    fireEvent.click(screen.getByRole('link', { name: 'Enter a valid email address' }));
    expect(document.activeElement).toBe(emailInput);
  });
});
