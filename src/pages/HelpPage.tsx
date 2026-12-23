import { Link } from 'react-router-dom';
import { ArrowRight, Mail, MessageCircleQuestion, Search } from 'lucide-react';
import { usePageTitle } from '../lib/usePageTitle';
import { FaqList } from '../components/FaqList';
import { faqs } from '../data/faqs';
import { PageCta } from '../components/PageCta';

export function HelpPage() {
  usePageTitle('Help & FAQs — ReLoop Tech');

  return (
    <>
      <section className="page-hero page-hero--cream">
        <div className="container page-hero__grid page-hero__grid--narrow">
          <div className="page-hero__copy">
            <p className="eyebrow">
              <MessageCircleQuestion size={15} aria-hidden="true" />
              Help centre
            </p>
            <h1>Questions, answered.</h1>
            <p className="page-hero__lede">
              Prices, student checks, warranties, postal repairs and the things nobody tells you before handing over a
              device.
            </p>
          </div>
          <div className="help-art" aria-hidden="true">
            <span className="help-art__mark">?</span>
            <span className="help-art__ring" />
          </div>
        </div>
      </section>

      <section className="section section--paper">
        <div className="container help-layout">
          <div className="help-main">
            <div className="section-head">
              <div>
                <p className="eyebrow">FAQs</p>
                <h2>The useful answers.</h2>
              </div>
            </div>
            <FaqList items={faqs} />
          </div>

          <aside className="help-aside" aria-label="More help">
            <div className="help-card">
              <span className="help-card__icon">
                <Mail size={22} aria-hidden="true" />
              </span>
              <h2>Still stuck?</h2>
              <p>
                Tell us the make, model and what is going wrong. We will point you to the right repair or tell you if
                we cannot help yet.
              </p>
              <a href="mailto:hello@relooptech.co.uk" className="btn btn--dark btn--block">
                Email the studio
              </a>
              <p className="help-card__small">We aim to reply within two working days.</p>
            </div>

            <div className="help-card help-card--soft">
              <span className="help-card__icon">
                <Search size={22} aria-hidden="true" />
              </span>
              <h2>Already booked?</h2>
              <p>Find your repair details with your booking reference and the email you used.</p>
              <Link to="/manage" className="btn btn--outline btn--block">
                Manage my booking
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
          </aside>
        </div>
      </section>

      <PageCta
        title="No question needed. Just a repair."
        text="Pick a repair, choose a handover and get a clear quote before any work starts."
        primary={{ label: 'Book a repair', to: '/book' }}
        secondary={{ label: 'Browse prices', to: '/services' }}
      />
    </>
  );
}
