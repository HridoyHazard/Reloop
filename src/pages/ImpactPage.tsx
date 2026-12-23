import { Link } from 'react-router-dom';
import { ArrowRight, CircleAlert, Leaf, Recycle, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import rawCatalog from '../../shared/catalog.json';
import type { Catalog } from '../types';
import { usePageTitle } from '../lib/usePageTitle';
import { ImpactTracker } from '../components/ImpactTracker';
import { PageCta } from '../components/PageCta';

const catalog = rawCatalog as Catalog;

export function ImpactPage() {
  usePageTitle('Impact — ReLoop Tech');

  return (
    <>
      <section className="page-hero page-hero--dark on-dark">
        <div className="container page-hero__grid">
          <div className="page-hero__copy">
            <p className="eyebrow eyebrow--lime">
              <Leaf size={15} aria-hidden="true" />
              Impact
            </p>
            <h1>Fix the device. Break the upgrade cycle.</h1>
            <p className="page-hero__lede">
              Every repair avoids another device leaving use too early. We track what we can, label what we are
              estimating and keep the numbers honest.
            </p>
            <div className="page-hero__actions">
              <Link to="/book" className="btn btn--primary btn--lg">
                Book a repair
                <ArrowRight size={19} aria-hidden="true" />
              </Link>
              <Link to="/how-it-works" className="btn btn--ghost-light btn--lg">
                See the process
              </Link>
            </div>
          </div>
          <div className="impact-hero-art" aria-hidden="true">
            <span className="impact-hero-art__circle impact-hero-art__circle--one" />
            <span className="impact-hero-art__circle impact-hero-art__circle--two" />
            <Recycle size={104} strokeWidth={1.1} />
            <span>Keep it in the loop</span>
          </div>
        </div>
      </section>

      <section className="section section--paper">
        <div className="container impact-page">
          <div className="impact-page__intro">
            <p className="eyebrow">The live counter</p>
            <h2>Small repairs, measurable loop.</h2>
            <p>
              This counter grows with every booking made through this prototype. Impact is projected from the number
              of active bookings and our planning assumptions, not from completed repair audits.
            </p>
          </div>
          <ImpactTracker variant="full" />
        </div>
      </section>

      <section className="section section--cream">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">Why it matters</p>
              <h2>Two global goals, one practical habit.</h2>
            </div>
            <p className="section-head__aside">United Nations Sustainable Development Goals</p>
          </div>
          <div className="sdg-grid">
            <article className="sdg-card">
              <span className="sdg-card__number">12</span>
              <div>
                <h3>Responsible consumption and production</h3>
                <p>
                  Extending the life of phones and laptops keeps materials in use for longer and reduces the demand
                  for new devices.
                </p>
              </div>
            </article>
            <article className="sdg-card">
              <span className="sdg-card__number">13</span>
              <div>
                <h3>Climate action</h3>
                <p>
                  Manufacturing a new device carries a large carbon cost. Repair is usually the lower-impact option
                  when the device still meets your needs.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="section section--paper">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">How we operate</p>
              <h2>Built to keep things moving.</h2>
            </div>
          </div>
          <div className="feature-grid feature-grid--three">
            <article className="feature-card">
              <span className="feature-card__icon">
                <Recycle size={22} aria-hidden="true" />
              </span>
              <h3>Parts out of the drawer</h3>
              <p>
                We plan to hold common parts for frequent repairs so a fix does not mean a week without your device.
              </p>
            </article>
            <article className="feature-card">
              <span className="feature-card__icon">
                <ShieldCheck size={22} aria-hidden="true" />
              </span>
              <h3>Repair over replacement</h3>
              <p>
                If a repair is not sensible, we say so. If it is, we quote it clearly and help you keep the device in
                use.
              </p>
            </article>
            <article className="feature-card">
              <span className="feature-card__icon">
                <TrendingUp size={22} aria-hidden="true" />
              </span>
              <h3>Tracked, then improved</h3>
              <p>
                Booking counts, repair types and recycled-part weights will be reviewed so the impact numbers get
                better over time.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="section section--cream">
        <div className="container honesty-panel">
          <div className="honesty-panel__head">
            <span className="honesty-panel__icon">
              <CircleAlert size={24} aria-hidden="true" />
            </span>
            <div>
              <p className="eyebrow">Read the small print</p>
              <h2>What we do not claim yet.</h2>
            </div>
          </div>
          <div className="honesty-panel__body">
            <p>
              The carbon and e-waste figures are illustrative planning assumptions: {catalog.impactAssumptions.ewasteKgPerRepair}{' '}
              kg of e-waste and {catalog.impactAssumptions.co2eKgPerRepair} kg CO₂e avoided per repair. They are not verified
              savings from a completed repair or a lifecycle audit.
            </p>
            <p>
              Before launch, these assumptions should be replaced with supplier data, recycling weights and a
              defensible carbon method. Until then, treat the tracker as a directional tool, not an environmental
              guarantee.
            </p>
            <ul className="check-list">
              <li>
                <Sparkles size={18} aria-hidden="true" />
                Year 1 target: {catalog.plannedRepairs} repairs
              </li>
              <li>
                <Leaf size={18} aria-hidden="true" />
                Projected target: {catalog.plannedRepairs * catalog.impactAssumptions.ewasteKgPerRepair} kg e-waste
                avoided
              </li>
              <li>
                <Recycle size={18} aria-hidden="true" />
                Projected target: {catalog.plannedRepairs * catalog.impactAssumptions.co2eKgPerRepair} kg CO₂e avoided
              </li>
            </ul>
          </div>
        </div>
      </section>

      <PageCta
        title="Keep your device in the loop."
        text="Book a repair, keep your data and send the old parts somewhere better than the bin."
        primary={{ label: 'Book a repair', to: '/book' }}
        secondary={{ label: 'See repair prices', to: '/services' }}
      />
    </>
  );
}
