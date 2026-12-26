import { Link } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, PackageCheck, Recycle, ShieldCheck, X } from 'lucide-react';
import rawCatalog from '../../shared/catalog.json';
import type { Catalog } from '../types';
import { usePageTitle } from '../lib/usePageTitle';
import { MethodCard } from '../components/MethodCard';
import { PageCta } from '../components/PageCta';

const catalog = rawCatalog as Catalog;

const STEPS = [
  {
    title: 'Choose the repair',
    text: 'Pick the closest match from our list, or book a diagnostic if you are not sure. You will see a from-price before you commit.',
  },
  {
    title: 'Book a handover',
    text: 'Reserve a studio slot, a Wednesday campus pop-up or a postal date. You get a booking reference and can manage it later.',
  },
  {
    title: 'We assess and quote',
    text: 'We check the device, confirm the fault and send the exact price. Nothing happens until you approve it.',
  },
  {
    title: 'Repair, test, collect',
    text: 'We fit the part, test the device and explain the warranty. Most common studio repairs are same-day.',
  },
];

const COVERED = [
  'A replacement part we supplied developing a fault',
  'Workmanship related to the repair we carried out',
  'A battery we fitted failing to hold charge within normal use',
  'A display or keyboard we fitted developing a defect',
];

const NOT_COVERED = [
  'New accidental damage after collection',
  'Liquid damage that happens after the repair',
  'Faults unrelated to the original repair',
  'Software, accounts or data issues',
  'Devices opened or modified by someone else after our repair',
];

export function HowItWorksPage() {
  usePageTitle('How it works — ReLoop Tech');

  return (
    <>
      <section className="page-hero page-hero--paper">
        <div className="container page-hero__grid page-hero__grid--narrow">
          <div className="page-hero__copy">
            <p className="eyebrow">How it works</p>
            <h1>A repair you can follow, start to finish.</h1>
            <p className="page-hero__lede">
              No mystery drop-offs and no surprise bills. You choose the repair, approve the quote and know where your
              old parts end up.
            </p>
            <div className="page-hero__actions">
              <Link to="/book" className="btn btn--primary btn--lg">
                Book a repair
                <ArrowRight size={19} aria-hidden="true" />
              </Link>
              <Link to="/help" className="btn btn--outline btn--lg">
                Read the FAQs
              </Link>
            </div>
          </div>
          <div className="process-seal" aria-hidden="true">
            <span className="process-seal__ring" />
            <img src="/brand/reloop-mark.webp" alt="" width="148" height="137" decoding="async" />
            <span className="process-seal__label">Quote first. Work second.</span>
          </div>
        </div>
      </section>

      <section className="section section--paper">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">The process</p>
              <h2>Four calm steps.</h2>
            </div>
            <p className="section-head__aside">Typical studio repair: 30–90 minutes</p>
          </div>
          <ol className="process-grid">
            {STEPS.map((step, index) => (
              <li key={step.title} className="process-card">
                <span className="process-card__num" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section section--cream">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">Handover</p>
              <h2>Come to us, meet us on campus, or post it.</h2>
            </div>
          </div>
          <div className="method-grid">
            {catalog.methods.map((method) => (
              <MethodCard key={method.id} method={method} />
            ))}
          </div>
        </div>
      </section>

      <section className="section section--paper" id="warranty">
        <div className="container">
          <div className="warranty-panel">
            <div className="warranty-panel__intro">
              <p className="eyebrow">
                <ShieldCheck size={15} aria-hidden="true" />
                Warranty
              </p>
              <h2>Six months on parts and labour.</h2>
              <p>
                The planned warranty gives you six months of cover on the replacement parts we supply and the
                workmanship of the repair. We explain the exact terms before you approve any work.
              </p>
              <span className="pill pill--outline">Planned launch terms</span>
            </div>
            <div className="warranty-panel__lists">
              <div className="warranty-list warranty-list--covered">
                <h3>
                  <CheckCircle2 size={20} aria-hidden="true" />
                  What is covered
                </h3>
                <ul>
                  {COVERED.map((item) => (
                    <li key={item}>
                      <Check size={16} aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="warranty-list warranty-list--excluded">
                <h3>
                  <X size={20} aria-hidden="true" />
                  What is not
                </h3>
                <ul>
                  {NOT_COVERED.map((item) => (
                    <li key={item}>
                      <X size={16} aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--dark on-dark">
        <div className="container parts-loop">
          <div className="parts-loop__copy">
            <p className="eyebrow eyebrow--lime">
              <Recycle size={15} aria-hidden="true" />
              The parts loop
            </p>
            <h2>Broken parts still have somewhere to go.</h2>
            <p>
              Replaced screens, batteries and components are kept separate and sent to a WEEE-authorised recycling
              partner. Batteries are treated as hazardous waste, not household rubbish.
            </p>
            <ul className="check-list check-list--light">
              <li>
                <PackageCheck size={18} aria-hidden="true" />
                Old parts stored safely until collection
              </li>
              <li>
                <Recycle size={18} aria-hidden="true" />
                WEEE-authorised partner for electronic waste
              </li>
              <li>
                <ShieldCheck size={18} aria-hidden="true" />
                Data-bearing storage handled with care
              </li>
            </ul>
          </div>
          <div className="parts-loop__card">
            <span className="parts-loop__badge">Before you hand over</span>
            <h3>Back up anything important.</h3>
            <p>
              No repair can guarantee data preservation. Back up photos, coursework and files first. If a repair needs
              access to your device, we will explain why.
            </p>
            <Link to="/help" className="text-link text-link--light">
              More data questions
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <PageCta
        title="Ready to start the loop?"
        text="Choose a repair, pick a time that fits around lectures and get a clear quote before any work starts."
        primary={{ label: 'Book a repair', to: '/book' }}
        secondary={{ label: 'Browse prices', to: '/services' }}
      />
    </>
  );
}
