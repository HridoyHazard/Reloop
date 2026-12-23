import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { usePageTitle } from '../lib/usePageTitle';

export function NotFoundPage() {
  usePageTitle('Page not found — ReLoop Tech');

  return (
    <section className="section section--cream not-found">
      <div className="container not-found__inner">
        <div className="not-found__ticket" aria-hidden="true">
          <span>404</span>
          <strong>Out of the loop</strong>
          <small>This page is not in the repair queue.</small>
        </div>
        <div className="not-found__copy">
          <p className="eyebrow">Page not found</p>
          <h1>That link has left the building.</h1>
          <p>
            The page you were looking for does not exist, or it moved. Head back to the homepage or go straight to
            booking.
          </p>
          <div className="not-found__actions">
            <Link to="/" className="btn btn--primary">
              <ArrowLeft size={18} aria-hidden="true" />
              Back home
            </Link>
            <Link to="/book" className="btn btn--outline">
              Book a repair
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
