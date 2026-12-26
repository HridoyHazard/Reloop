import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  GraduationCap,
  HeartHandshake,
  Leaf,
  MapPin,
  Recycle,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import rawCatalog from '../../shared/catalog.json';
import type { Catalog } from '../types';
import { usePageTitle } from '../lib/usePageTitle';
import { EstimateCard } from '../components/EstimateCard';
import { RepairCard } from '../components/RepairCard';
import { MethodCard } from '../components/MethodCard';
import { ImpactTracker } from '../components/ImpactTracker';
import { PageCta } from '../components/PageCta';

const catalog = rawCatalog as Catalog;

const PROMISES = [
  {
    icon: Wrench,
    title: 'Upfront prices',
    text: 'See the from-price before you book. Confirm the final quote before work starts.',
  },
  {
    icon: ShieldCheck,
    title: '6-month warranty',
    text: 'Planned cover on the parts we fit and the work we do. Clear terms, no shrugs.',
  },
  {
    icon: GraduationCap,
    title: '15% student discount',
    text: 'Built for student budgets. Verify with a university email or bring your ID.',
  },
  {
    icon: Recycle,
    title: 'Parts kept in the loop',
    text: 'Old screens and batteries go to a WEEE-authorised recycler, not landfill.',
  },
];

const STEPS = [
  {
    title: 'Pick your repair',
    text: 'Choose the closest match and see a from-price straight away. Not sure? Start with a diagnostic.',
  },
  {
    title: 'Book your handover',
    text: 'Choose the studio, a Wednesday campus pop-up or a tracked postal repair.',
  },
  {
    title: 'Approve the quote',
    text: 'We assess the device and confirm the exact price. No surprise work, no surprise bill.',
  },
  {
    title: 'Collect and keep going',
    text: 'Most common repairs are same-day at the studio. Your old parts are recycled properly.',
  },
];

export function HomePage() {
  usePageTitle('ReLoop Tech — Student phone & laptop repairs in London');

  const popularRepairs = catalog.repairs.filter((repair) => repair.popular).slice(0, 4);

  return (
    <>
      <section className="hero on-dark">
        <span className="hero__pattern" aria-hidden="true" />
        <div className="container hero__grid">
          <div className="hero__copy">
            <p className="eyebrow eyebrow--lime">
              <span className="eyebrow__dot" aria-hidden="true" />
              East London · Built for students
            </p>
            <h1 className="hero__title">
              Your device <em>isn&apos;t done</em> yet.
            </h1>
            <p className="hero__lede">
              Phone and laptop repairs with upfront prices, a 6-month warranty and old parts recycled properly. For
              London students who would rather fix what they have.
            </p>
            <div className="hero__actions">
              <Link to="/book" className="btn btn--primary btn--lg">
                Book a repair
                <ArrowRight size={19} aria-hidden="true" />
              </Link>
              <Link to="/services" className="btn btn--ghost-light btn--lg">
                See prices
              </Link>
            </div>
            <ul className="hero__proof" aria-label="Why choose ReLoop Tech">
              <li>
                <CheckCircle2 size={17} aria-hidden="true" />
                15% student discount
              </li>
              <li>
                <CheckCircle2 size={17} aria-hidden="true" />
                6-month warranty
              </li>
              <li>
                <CheckCircle2 size={17} aria-hidden="true" />
                Studio, campus or post
              </li>
            </ul>
          </div>

          <div className="hero__visual">
            <span className="hero__ring" aria-hidden="true" />
            <span className="hero__sun" aria-hidden="true" />
            <figure className="hero__photo">
              <div className="hero__photo-print">
                <img
                  src="/images/repair-bench-1200.jpg"
                  srcSet="/images/repair-bench-800.jpg 800w, /images/repair-bench-1200.jpg 1200w"
                  sizes="(max-width: 680px) 90vw, 240px"
                  width="1200"
                  height="800"
                  alt="A technician repairing a smartphone circuit board under a microscope on a teal workbench"
                  fetchPriority="high"
                  decoding="async"
                />
              </div>
              <figcaption>
                <span className="hero__photo-title">On the bench</span>
                <span className="hero__photo-credit">
                  Stock photo by{' '}
                  <a
                    href="https://www.pexels.com/photo/man-person-smartphone-broken-6755092/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Tima Miroshnichenko
                    <span className="visually-hidden"> (Pexels photo page, opens in new tab)</span>
                  </a>{' '}
                  on Pexels
                </span>
              </figcaption>
              <span className="loop-seal" aria-hidden="true">
                <svg viewBox="0 0 120 120" className="loop-seal__text">
                  <defs>
                    <path
                      id="loop-seal-path"
                      d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0"
                    />
                  </defs>
                  <text>
                    <textPath href="#loop-seal-path" startOffset="0%">
                      REPAIR · REUSE · RELOOP · REPAIR · REUSE · RELOOP ·
                    </textPath>
                  </text>
                </svg>
                <img src="/brand/reloop-mark.webp" alt="" width="52" height="48" />
              </span>
            </figure>
            <EstimateCard />
          </div>
        </div>
      </section>

      <section className="promise-strip" aria-label="The ReLoop promise">
        <div className="container promise-strip__grid">
          {PROMISES.map((promise) => {
            const Icon = promise.icon;
            return (
              <div className="promise" key={promise.title}>
                <span className="promise__icon">
                  <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div>
                  <h2>{promise.title}</h2>
                  <p>{promise.text}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="section section--paper">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">Most-booked repairs</p>
              <h2>Start with what&apos;s broken.</h2>
              <p className="section-head__lede">
                Common phone and laptop fixes, with a clear from-price. Student discount is applied when you book.
              </p>
            </div>
            <Link to="/services" className="text-link">
              All repairs &amp; prices
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>

          <div className="repair-grid repair-grid--home">
            {popularRepairs.map((repair) => (
              <RepairCard key={repair.id} repair={repair} student={false} detailed={false} />
            ))}
          </div>
        </div>
      </section>

      <section className="section section--cream">
        <div className="container split">
          <div className="split__intro">
            <p className="eyebrow">How it works</p>
            <h2>Four steps. No mystery.</h2>
            <p>
              We quote first and repair second. You stay in control of the price and the pace, whether you visit the
              studio or send your device by post.
            </p>
            <Link to="/how-it-works" className="btn btn--dark">
              See the full process
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <p className="split__note">
              <Clock size={17} aria-hidden="true" />
              Many common repairs are finished in 30–90 minutes at the studio.
            </p>
          </div>

          <ol className="step-list">
            {STEPS.map((step, index) => (
              <li key={step.title} className="step-list__item">
                <span className="step-list__num" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="student-band" aria-labelledby="student-band-title">
        <div className="container student-band__inner">
          <div className="student-band__copy">
            <p className="eyebrow">
              <Sparkles size={15} aria-hidden="true" />
              Student pricing
            </p>
            <h2 id="student-band-title">Student? Take 15% off.</h2>
            <p>
              A student loan should not decide whether your laptop survives the term. Tick the student box when you
              book. A <strong>.ac.uk</strong> email verifies instantly; otherwise bring your student ID to handover.
            </p>
            <Link to="/book?student=1" className="btn btn--dark">
              Book with student discount
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>

          <div className="student-band__example" aria-label="Student discount example">
            <span className="student-band__ticket-label">Example repair</span>
            <div className="student-band__example-row">
              <span>Phone battery</span>
              <span className="student-band__was">£45</span>
            </div>
            <div className="student-band__example-total">
              <span>Student price</span>
              <strong>£38.25</strong>
            </div>
            <p>£6.75 saved — enough for a week of coffees, or one very responsible grocery shop.</p>
          </div>
        </div>
      </section>

      <section className="section section--dark on-dark">
        <div className="container impact-home">
          <div className="impact-home__copy">
            <p className="eyebrow eyebrow--lime">Impact, not greenwash</p>
            <h2>Every repair keeps a device in the loop.</h2>
            <p>
              Replacing a working phone or laptop is expensive for you and the planet. We fix what is broken, keep
              usable devices going and send replaced parts to proper recycling.
            </p>
            <ul className="check-list check-list--light">
              <li>
                <Leaf size={18} aria-hidden="true" />
                Fewer devices retired before their time
              </li>
              <li>
                <Recycle size={18} aria-hidden="true" />
                WEEE-authorised recycling for old parts
              </li>
              <li>
                <HeartHandshake size={18} aria-hidden="true" />
                Clear numbers, including what we cannot verify yet
              </li>
            </ul>
            <Link to="/impact" className="btn btn--ghost-light">
              See how we measure impact
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
          <ImpactTracker />
        </div>
      </section>

      <section className="section section--paper">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">Choose your handover</p>
              <h2>Three ways to get it fixed.</h2>
            </div>
            <p className="section-head__aside">
              <MapPin size={17} aria-hidden="true" />
              East London base + one campus pop-up
            </p>
          </div>
          <div className="method-grid">
            {catalog.methods.map((method) => (
              <MethodCard key={method.id} method={method} />
            ))}
          </div>
        </div>
      </section>

      <PageCta
        eyebrow="The best device is the one you already own"
        title="Fix it. Keep it. ReLoop it."
        text="Book a repair in a few minutes, or start with a diagnostic if you are not sure what is wrong."
        primary={{ label: 'Book a repair', to: '/book' }}
        secondary={{ label: 'See all prices', to: '/services' }}
      />
    </>
  );
}
