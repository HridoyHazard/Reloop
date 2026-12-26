import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

interface CtaLink {
  label: string;
  to: string;
}

interface PageCtaProps {
  eyebrow?: string;
  title: string;
  text: string;
  primary: CtaLink;
  secondary?: CtaLink;
}

export function PageCta({
  eyebrow = 'Ready when you are',
  title,
  text,
  primary,
  secondary,
}: PageCtaProps) {
  return (
    <section className="page-cta on-dark" aria-labelledby="page-cta-title">
      <div className="container page-cta__inner">
        <div className="page-cta__art" aria-hidden="true">
          <span className="page-cta__ring" />
          <img src="/brand/reloop-mark.webp" alt="" width="168" height="156" loading="lazy" decoding="async" />
        </div>
        <div className="page-cta__copy">
          <p className="eyebrow eyebrow--lime">{eyebrow}</p>
          <h2 id="page-cta-title">{title}</h2>
          <p>{text}</p>
        </div>
        <div className="page-cta__actions">
          <Link to={primary.to} className="btn btn--primary btn--lg">
            {primary.label}
            <ArrowRight size={19} aria-hidden="true" />
          </Link>
          {secondary ? (
            <Link to={secondary.to} className="btn btn--ghost-light btn--lg">
              {secondary.label}
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
