import { useEffect, useRef } from 'react';
import { CircleAlert } from 'lucide-react';
import type { FieldError } from '../types';

interface ErrorSummaryProps {
  errors: FieldError[];
  title?: string;
  headingId?: string;
}

export function ErrorSummary({
  errors,
  title = 'There is a problem',
  headingId = 'error-summary-title',
}: ErrorSummaryProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const errorKey = errors.map((error) => `${error.field}:${error.message}`).join('|');

  useEffect(() => {
    if (errors.length > 0) {
      summaryRef.current?.focus();
    }
    // Only re-focus when the set of errors actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorKey]);

  if (errors.length === 0) return null;

  function handleErrorClick(event: React.MouseEvent<HTMLAnchorElement>, targetId: string) {
    event.preventDefault();
    const target = document.getElementById(targetId);
    if (!target) return;
    target.focus();
    target.scrollIntoView({
      block: 'center',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }

  return (
    <div
      ref={summaryRef}
      className="error-summary"
      role="group"
      aria-labelledby={headingId}
      tabIndex={-1}
    >
      <div className="error-summary__head">
        <CircleAlert size={22} aria-hidden="true" />
        <h2 id={headingId}>
          {title}
          <span className="error-summary__count">
            {errors.length} {errors.length === 1 ? 'thing needs' : 'things need'} checking
          </span>
        </h2>
      </div>
      <ul className="error-summary__list">
        {errors.map((error) => (
          <li key={`${error.field}-${error.message}`}>
            <a href={`#${error.targetId}`} onClick={(event) => handleErrorClick(event, error.targetId)}>
              {error.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
