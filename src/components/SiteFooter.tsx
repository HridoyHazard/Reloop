import { Link } from 'react-router-dom';
import { ArrowUpRight, Mail, MapPin } from 'lucide-react';
import { Logo } from './Logo';
import { useAuth } from '../lib/auth';

const FOOTER_LINKS = [
  { to: '/services', label: 'Repairs & prices' },
  { to: '/exchange', label: 'Exchange' },
  { to: '/market', label: 'Used parts' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/impact', label: 'Impact' },
  { to: '/help', label: 'Help & FAQs' },
  { to: '/book', label: 'Book a repair' },
  { to: '/manage', label: 'Manage booking' },
];

export function SiteFooter() {
  const { user } = useAuth();
  const accountLink = user
    ? { to: user.role === 'admin' ? '/admin' : '/account', label: user.role === 'admin' ? 'Admin console' : 'Your account' }
    : { to: '/login', label: 'Sign in' };

  return (
    <footer className="site-footer on-dark">
      <div className="container">
        <div className="site-footer__grid">
          <div className="site-footer__brand">
            <Logo theme="light" />
            <p className="site-footer__blurb">
              Affordable, sustainable phone and laptop repairs for London students. Fix what you have. Keep it in the loop.
            </p>
            <p className="site-footer__seal">
              <span>Repair</span>
              <span aria-hidden="true">•</span>
              <span>Reuse</span>
              <span aria-hidden="true">•</span>
              <span>ReLoop</span>
            </p>
          </div>

          <nav className="site-footer__col" aria-label="Footer">
            <h2 className="site-footer__heading">Explore</h2>
            <ul className="site-footer__links">
              {[...FOOTER_LINKS, accountLink].map((link) => (
                <li key={link.to}>
                  <Link to={link.to}>
                    {link.label}
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="site-footer__col">
            <h2 className="site-footer__heading">Find us</h2>
            <ul className="site-footer__contact">
              <li>
                <MapPin size={18} aria-hidden="true" />
                <span>
                  East London studio
                  <small>Exact address shared after you book.</small>
                </span>
              </li>
              <li>
                <MapPin size={18} aria-hidden="true" />
                <span>
                  Campus pop-up
                  <small>Wednesdays during term time. Desk confirmed after booking.</small>
                </span>
              </li>
              <li>
                <Mail size={18} aria-hidden="true" />
                <a href="mailto:hello@relooptech.co.uk">hello@relooptech.co.uk</a>
              </li>
            </ul>
          </div>
        </div>

        <div className="site-footer__bottom">
          <p>© {new Date().getFullYear()} ReLoop Tech. Built as a working website prototype.</p>
          <p>
            Prices, warranty terms and impact figures on this site are illustrative planning estimates, confirmed before any work starts.
          </p>
        </div>
      </div>
    </footer>
  );
}
