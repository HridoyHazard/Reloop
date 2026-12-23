import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { usePageTitle } from '../lib/usePageTitle';

interface PlaceholderPageProps {
  title: string;
  description?: string;
}

export default function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  usePageTitle(`${title} — ReLoop Tech`);

  return (
    <section className="section section--cream">
      <div className="container">
        <div className="placeholder-page">
          <p className="eyebrow">ReLoop parts exchange</p>
          <h1>{title}</h1>
          <p className="muted">
            {description ?? 'This page is being prepared.'}
          </p>
          <Link to="/" className="btn btn--outline">
            <ArrowLeft size={18} aria-hidden="true" />
            Back home
          </Link>
        </div>
      </div>
    </section>
  );
}
